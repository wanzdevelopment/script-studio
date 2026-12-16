import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { DOCUMENT_TYPES } from "@/lib/domain/enums";

const CreateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  docType: z.enum(DOCUMENT_TYPES).default("custom"),
  projectId: z.string().trim().nullable().optional(),
  content: z.string().max(2000000).optional().default(""),
});

export async function GET(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const { searchParams } = new URL(request.url);

    const q = (searchParams.get("q") || "").trim();
    const projectId = searchParams.get("projectId") || "";
    const docType = searchParams.get("docType") || "";
    const archived = searchParams.get("archived") === "true";

    const documents = await prisma.document.findMany({
      where: {
        workspaceId: workspace.id,
        deletedAt: null,
        isArchived: archived,
        ...(projectId === "standalone"
          ? { projectId: null }
          : projectId && projectId !== "all"
            ? { projectId }
            : {}),
        ...(docType && docType !== "all" ? { docType } : {}),
        ...(q
          ? {
              OR: [{ title: { contains: q } }, { content: { contains: q } }],
            }
          : {}),
      },
      include: {
        project: { select: { id: true, title: true } },
        _count: { select: { versions: true, attachments: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    return apiOk({ documents });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const body = await request.json();
    const input = CreateDocumentSchema.parse(body);

    let resolvedProjectId: string | null = null;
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
      resolvedProjectId = proj.id;
    }

    const doc = await prisma.$transaction(async (tx) => {
      const created = await tx.document.create({
        data: {
          workspaceId: workspace.id,
          projectId: resolvedProjectId,
          docType: input.docType,
          title: input.title,
          content: input.content,
          currentRevision: 1,
          lastOpenedAt: new Date(),
        },
      });

      await tx.documentVersion.create({
        data: {
          documentId: created.id,
          versionNumber: 1,
          label: "v1",
          content: input.content,
        },
      });

      return tx.document.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          project: { select: { id: true, title: true } },
          versions: { orderBy: { versionNumber: "desc" } },
          attachments: { orderBy: { createdAt: "desc" } },
        },
      });
    });

    return apiOk({ document: doc }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
