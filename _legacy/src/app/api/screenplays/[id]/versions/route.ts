import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const CreateVersionSchema = z.object({
  label: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(2000).optional().default(""),
  markAsCurrent: z.boolean().optional().default(true),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const includeSnapshot = searchParams.get("includeSnapshot") === "true";

    const screenplay = await prisma.screenplay.findFirst({
      where: {
        id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!screenplay) return apiError("Screenplay not found", 404);

    const versions = await prisma.screenplayVersion.findMany({
      where: { screenplayId: screenplay.id },
      orderBy: { versionNumber: "desc" },
      select: {
        id: true,
        screenplayId: true,
        versionNumber: true,
        label: true,
        notes: true,
        isCurrent: true,
        createdAt: true,
        snapshotJson: includeSnapshot,
      },
    });

    return apiOk({ versions });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const screenplay = await prisma.screenplay.findFirst({
      where: {
        id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      include: {
        elements: { orderBy: { sortOrder: "asc" } },
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });
    if (!screenplay) return apiError("Screenplay not found", 404);

    const body = await request.json();
    const input = CreateVersionSchema.parse(body);

    const nextNumber = (screenplay.versions[0]?.versionNumber ?? 0) + 1;
    const snapshot = screenplay.elements.map((el) => ({
      id: el.id,
      type: el.type,
      content: el.content,
      sceneId: el.sceneId,
    }));

    const version = await prisma.$transaction(async (tx) => {
      if (input.markAsCurrent) {
        await tx.screenplayVersion.updateMany({
          where: { screenplayId: screenplay.id },
          data: { isCurrent: false },
        });
      }

      const created = await tx.screenplayVersion.create({
        data: {
          screenplayId: screenplay.id,
          versionNumber: nextNumber,
          label: input.label,
          notes: input.notes,
          isCurrent: input.markAsCurrent,
          snapshotJson: JSON.stringify(snapshot),
        },
      });

      if (input.markAsCurrent) {
        await tx.screenplay.update({
          where: { id: screenplay.id },
          data: { currentVersionId: created.id },
        });
      }

      return created;
    });

    const versions = await prisma.screenplayVersion.findMany({
      where: { screenplayId: screenplay.id },
      orderBy: { versionNumber: "desc" },
      select: {
        id: true,
        versionNumber: true,
        label: true,
        notes: true,
        isCurrent: true,
        createdAt: true,
      },
    });

    return apiOk({ version, versions }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
