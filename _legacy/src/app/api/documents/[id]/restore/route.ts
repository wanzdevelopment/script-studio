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

    const existing = await prisma.document.findFirst({
      where: { id, workspaceId: workspace.id },
      select: { id: true },
    });
    if (!existing) {
      return apiError("Document not found", 404);
    }

    const doc = await prisma.document.update({
      where: { id: existing.id },
      data: {
        deletedAt: null,
        isArchived: false,
        archivedAt: null,
      },
    });

    return apiOk({ document: doc });
  } catch (err) {
    return handleApiError(err);
  }
}
