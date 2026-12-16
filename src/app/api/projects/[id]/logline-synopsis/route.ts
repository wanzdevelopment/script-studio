import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { SYNOPSIS_SLOTS, type SynopsisSlot } from "@/lib/story/templates";

const SLOT_DOC_TYPE: Record<SynopsisSlot, string> = {
  logline: "synopsis",
  one_sentence_premise: "synopsis",
  short_synopsis: "synopsis",
  long_synopsis: "synopsis",
  full_synopsis: "synopsis",
};

function slotMetaKey(slot: SynopsisSlot) {
  return `story_slot:${slot}`;
}

async function ensureSlotsForProject(
  workspaceId: string,
  projectId: string,
  projectLogline: string
) {
  const existingDocs = await prisma.document.findMany({
    where: {
      workspaceId,
      projectId,
      deletedAt: null,
      formatMetaJson: { contains: "story_slot:" },
    },
    include: {
      versions: { orderBy: { versionNumber: "desc" } },
    },
  });

  const bySlot = new Map<SynopsisSlot, (typeof existingDocs)[number]>();
  for (const d of existingDocs) {
    for (const s of SYNOPSIS_SLOTS) {
      if (d.formatMetaJson.includes(slotMetaKey(s))) {
        bySlot.set(s, d);
      }
    }
  }

  for (const slot of SYNOPSIS_SLOTS) {
    if (!bySlot.has(slot)) {
      const initialContent = slot === "logline" ? projectLogline : "";
      const created = await prisma.$transaction(async (tx) => {
        const doc = await tx.document.create({
          data: {
            workspaceId,
            projectId,
            docType: SLOT_DOC_TYPE[slot],
            title: slot,
            content: initialContent,
            formatMetaJson: JSON.stringify({ storySlot: slot, tag: slotMetaKey(slot) }),
            currentRevision: 1,
          },
        });
        await tx.documentVersion.create({
          data: {
            documentId: doc.id,
            versionNumber: 1,
            label: "v1",
            content: initialContent,
          },
        });
        return tx.document.findUniqueOrThrow({
          where: { id: doc.id },
          include: { versions: { orderBy: { versionNumber: "desc" } } },
        });
      });
      bySlot.set(slot, created);
    }
  }

  return SYNOPSIS_SLOTS.map((slot) => ({
    slot,
    document: bySlot.get(slot)!,
  }));
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true, logline: true },
    });
    if (!project) return apiError("Project not found", 404);

    const slots = await ensureSlotsForProject(
      workspace.id,
      project.id,
      project.logline
    );
    return apiOk({ slots });
  } catch (err) {
    return handleApiError(err);
  }
}

const SaveSlotSchema = z.object({
  slot: z.enum(SYNOPSIS_SLOTS),
  content: z.string().max(200000).optional(),
  createVersion: z.boolean().optional().default(false),
  versionLabel: z.string().trim().max(120).optional(),
  restoreVersionId: z.string().trim().optional(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true, logline: true },
    });
    if (!project) return apiError("Project not found", 404);

    const body = await request.json();
    const input = SaveSlotSchema.parse(body);

    const slots = await ensureSlotsForProject(
      workspace.id,
      project.id,
      project.logline
    );
    const targetDoc = slots.find((s) => s.slot === input.slot)?.document;
    if (!targetDoc) return apiError("Slot not found", 404);

    await prisma.$transaction(async (tx) => {
      let nextContent =
        input.content !== undefined ? input.content : targetDoc.content;
      const topRev = targetDoc.versions[0]?.versionNumber ?? targetDoc.currentRevision;

      if (input.restoreVersionId) {
        const targetVer = await tx.documentVersion.findFirst({
          where: { id: input.restoreVersionId, documentId: targetDoc.id },
        });
        if (!targetVer) throw new Error("VERSION_NOT_FOUND");
        nextContent = targetVer.content;
        const nextRev = topRev + 1;

        await tx.documentVersion.create({
          data: {
            documentId: targetDoc.id,
            versionNumber: nextRev,
            label: `Restored v${targetVer.versionNumber}`,
            content: nextContent,
          },
        });
        await tx.document.update({
          where: { id: targetDoc.id },
          data: { content: nextContent, currentRevision: nextRev },
        });
      } else {
        let nextRev = targetDoc.currentRevision;
        if (input.createVersion) {
          nextRev = topRev + 1;
          await tx.documentVersion.create({
            data: {
              documentId: targetDoc.id,
              versionNumber: nextRev,
              label: input.versionLabel?.trim() || `v${nextRev}`,
              content: nextContent,
            },
          });
        }
        await tx.document.update({
          where: { id: targetDoc.id },
          data: { content: nextContent, currentRevision: nextRev },
        });
      }

      // Cross-module consistency: sync Project.logline whenever logline slot updates
      if (input.slot === "logline") {
        await tx.project.update({
          where: { id: project.id },
          data: { logline: nextContent.trim().slice(0, 1000) },
        });
      }
    });

    const refreshed = await ensureSlotsForProject(
      workspace.id,
      project.id,
      project.logline
    );
    return apiOk({ slots: refreshed });
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_NOT_FOUND") {
      return apiError("Version not found", 404);
    }
    return handleApiError(err);
  }
}
