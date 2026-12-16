import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { DOCUMENT_TYPES } from "@/lib/domain/enums";
import { deleteStoredFile } from "@/lib/security/storage";

const UpdateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  docType: z.enum(DOCUMENT_TYPES).optional(),
  projectId: z.string().trim().nullable().optional(),
  content: z.string().max(2000000).optional(),
  isArchived: z.boolean().optional(),
  createVersion: z.boolean().optional(),
  versionLabel: z.string().trim().max(120).optional(),
  restoreVersionId: z.string().trim().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.document.findFirst({
      where: { id, workspaceId: workspace.id },
      select: { id: true },
    });
    if (!existing) {
      return apiError("Document not found", 404);
    }

    const doc = await prisma.document.update({
      where: { id: existing.id },
      data: { lastOpenedAt: new Date() },
      include: {
        project: { select: { id: true, title: true } },
        versions: { orderBy: { versionNumber: "desc" } },
        attachments: { orderBy: { createdAt: "desc" } },
      },
    });

    return apiOk({ document: doc });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.document.findFirst({
      where: { id, workspaceId: workspace.id },
      include: {
        versions: { orderBy: { versionNumber: "desc" }, take: 1 },
      },
    });
    if (!existing) {
      return apiError("Document not found", 404);
    }

    const body = await request.json();
    const input = UpdateDocumentSchema.parse(body);

    if (input.projectId) {
      const proj = await prisma.project.findFirst({
        where: {
          id: input.projectId,
          workspaceId: workspace.id,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!proj) {
        return apiError("Linked project not found", 404);
      }
    }

    const doc = await prisma.$transaction(async (tx) => {
      if (input.restoreVersionId) {
        const targetVersion = await tx.documentVersion.findFirst({
          where: { id: input.restoreVersionId, documentId: existing.id },
        });
        if (!targetVersion) {
          throw new Error("VERSION_NOT_FOUND");
        }
        const nextRev =
          (existing.versions[0]?.versionNumber ?? existing.currentRevision) + 1;

        await tx.documentVersion.create({
          data: {
            documentId: existing.id,
            versionNumber: nextRev,
            label: `Restored from v${targetVersion.versionNumber}`,
            content: targetVersion.content,
          },
        });

        await tx.document.update({
          where: { id: existing.id },
          data: {
            content: targetVersion.content,
            currentRevision: nextRev,
          },
        });
      } else {
        let nextRevision = existing.currentRevision;
        const nextContent =
          input.content !== undefined ? input.content : existing.content;

        if (input.createVersion) {
          nextRevision =
            (existing.versions[0]?.versionNumber ?? existing.currentRevision) + 1;
          await tx.documentVersion.create({
            data: {
              documentId: existing.id,
              versionNumber: nextRevision,
              label: input.versionLabel?.trim() || `v${nextRevision}`,
              content: nextContent,
            },
          });
        }

        await tx.document.update({
          where: { id: existing.id },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.docType !== undefined ? { docType: input.docType } : {}),
            ...(input.projectId !== undefined
              ? { projectId: input.projectId }
              : {}),
            ...(input.content !== undefined ? { content: input.content } : {}),
            ...(input.isArchived !== undefined
              ? {
                  isArchived: input.isArchived,
                  archivedAt: input.isArchived ? new Date() : null,
                }
              : {}),
            currentRevision: nextRevision,
          },
        });
      }

      return tx.document.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          project: { select: { id: true, title: true } },
          versions: { orderBy: { versionNumber: "desc" } },
          attachments: { orderBy: { createdAt: "desc" } },
        },
      });
    });

    return apiOk({ document: doc });
  } catch (err) {
    if (err instanceof Error && err.message === "VERSION_NOT_FOUND") {
      return apiError("Version not found", 404);
    }
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";

    const existing = await prisma.document.findFirst({
      where: { id, workspaceId: workspace.id },
      include: { attachments: true },
    });
    if (!existing) {
      return apiError("Document not found", 404);
    }

    if (!permanent) {
      const updated = await prisma.document.update({
        where: { id: existing.id },
        data: { deletedAt: new Date() },
      });
      return apiOk({ deleted: true, permanent: false, document: updated });
    }

    const attachmentsToClean = existing.attachments;
    await prisma.document.delete({ where: { id: existing.id } });

    for (const att of attachmentsToClean) {
      await prisma.attachment.deleteMany({ where: { id: att.id } });
      await deleteStoredFile(att.storagePath);
    }

    return apiOk({ deleted: true, permanent: true });
  } catch (err) {
    return handleApiError(err);
  }
}
