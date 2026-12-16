import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id },
      select: { id: true, status: true },
    });
    if (!existing) {
      return apiError("Project not found", 404);
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: {
        deletedAt: null,
        isArchived: false,
        archivedAt: null,
        status:
          existing.status === "archived" ? "in_development" : existing.status,
      },
    });

    return apiOk({ project });
  } catch (err) {
    return handleApiError(err);
  }
}
