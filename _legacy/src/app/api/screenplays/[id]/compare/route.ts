import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import {
  compareScreenplaySnapshots,
  type SnapshotElement,
} from "@/lib/screenplay/diff";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);

    const baseId = searchParams.get("base") || "";
    const targetId = searchParams.get("target") || "current";

    const screenplay = await prisma.screenplay.findFirst({
      where: {
        id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      include: {
        elements: { orderBy: { sortOrder: "asc" } },
        versions: { orderBy: { versionNumber: "desc" } },
      },
    });
    if (!screenplay) return apiError("Screenplay not found", 404);

    const resolveSide = (sideId: string) => {
      if (sideId === "current") {
        return {
          meta: {
            id: "current",
            label: "Current Live Draft",
            versionNumber: null,
            createdAt: screenplay.updatedAt,
          },
          elements: screenplay.elements.map((e) => ({
            id: e.id,
            type: e.type,
            content: e.content,
            sceneId: e.sceneId,
          })),
        };
      }
      const v = screenplay.versions.find((ver) => ver.id === sideId);
      if (!v) return null;
      return {
        meta: {
          id: v.id,
          label: v.label,
          versionNumber: v.versionNumber,
          createdAt: v.createdAt,
        },
        elements: safeJsonParse<SnapshotElement[]>(v.snapshotJson, []),
      };
    };

    const defaultBase =
      screenplay.versions[1]?.id || screenplay.versions[0]?.id || "current";
    const base = resolveSide(baseId || defaultBase);
    const target = resolveSide(targetId);

    if (!base || !target) {
      return apiError("Requested version not found", 404);
    }

    const diff = compareScreenplaySnapshots(base.elements, target.elements);

    return apiOk({
      baseMeta: base.meta,
      targetMeta: target.meta,
      diff,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
