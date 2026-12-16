import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { SCRIPT_FORMATS } from "@/lib/domain/enums";
import { loadScreenplayWorkspacePayload } from "@/lib/screenplay/server";

const PatchScreenplaySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  formatStandard: z.enum(SCRIPT_FORMATS).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const payload = await loadScreenplayWorkspacePayload(id, workspace.id);
    if (!payload) return apiError("Screenplay not found", 404);

    await prisma.project.update({
      where: { id: payload.project.id },
      data: { lastOpenedAt: new Date() },
    });

    return apiOk(payload);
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

    const existing = await prisma.screenplay.findFirst({
      where: { id, deletedAt: null, project: { workspaceId: workspace.id } },
      select: { id: true },
    });
    if (!existing) return apiError("Screenplay not found", 404);

    const body = await request.json();
    const input = PatchScreenplaySchema.parse(body);

    const screenplay = await prisma.screenplay.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.formatStandard !== undefined
          ? { formatStandard: input.formatStandard }
          : {}),
      },
    });

    return apiOk({ screenplay });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.screenplay.findFirst({
      where: { id, deletedAt: null, project: { workspaceId: workspace.id } },
      select: { id: true },
    });
    if (!existing) return apiError("Screenplay not found", 404);

    await prisma.screenplay.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
