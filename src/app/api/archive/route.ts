import { apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const { workspace } = await requireAuth();

    const [archivedProjects, trashedProjects, archivedDocuments, trashedDocuments] =
      await Promise.all([
        prisma.project.findMany({
          where: {
            workspaceId: workspace.id,
            deletedAt: null,
            isArchived: true,
          },
          orderBy: { archivedAt: "desc" },
        }),
        prisma.project.findMany({
          where: {
            workspaceId: workspace.id,
            deletedAt: { not: null },
          },
          orderBy: { deletedAt: "desc" },
        }),
        prisma.document.findMany({
          where: {
            workspaceId: workspace.id,
            deletedAt: null,
            isArchived: true,
          },
          include: { project: { select: { id: true, title: true } } },
          orderBy: { archivedAt: "desc" },
        }),
        prisma.document.findMany({
          where: {
            workspaceId: workspace.id,
            deletedAt: { not: null },
          },
          include: { project: { select: { id: true, title: true } } },
          orderBy: { deletedAt: "desc" },
        }),
      ]);

    return apiOk({
      archivedProjects,
      trashedProjects,
      archivedDocuments,
      trashedDocuments,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
