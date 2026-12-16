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
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      return apiError("Project not found", 404);
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: {
        isArchived: true,
        archivedAt: new Date(),
        status: "archived",
      },
    });

    return apiOk({ project });
  } catch (err) {
    return handleApiError(err);
  }
}
