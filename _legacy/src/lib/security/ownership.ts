import { prisma } from "@/lib/db";

export async function validateProjectForeignKeys(params: {
  workspaceId: string;
  projectId: string;
  sceneId?: string | null;
  storyStructureId?: string | null;
  episodeId?: string | null;
  characterId?: string | null;
  storyElementId?: string | null;
  characterIds?: string[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { workspaceId, projectId } = params;

  if (params.sceneId) {
    const sc = await prisma.scene.findFirst({
      where: {
        id: params.sceneId,
        deletedAt: null,
        screenplay: {
          projectId,
          deletedAt: null,
          project: { workspaceId },
        },
      },
      select: { id: true },
    });
    if (!sc) return { ok: false, error: "Linked scene not found in project" };
  }

  if (params.storyStructureId) {
    const st = await prisma.storyStructure.findFirst({
      where: {
        id: params.storyStructureId,
        projectId,
        project: { workspaceId },
      },
      select: { id: true },
    });
    if (!st) {
      return { ok: false, error: "Linked story structure not found in project" };
    }
  }

  if (params.episodeId) {
    const ep = await prisma.episode.findFirst({
      where: {
        id: params.episodeId,
        projectId,
        deletedAt: null,
        project: { workspaceId },
      },
      select: { id: true },
    });
    if (!ep) return { ok: false, error: "Linked episode not found in project" };
  }

  if (params.characterId) {
    const ch = await prisma.character.findFirst({
      where: {
        id: params.characterId,
        workspaceId,
        deletedAt: null,
        OR: [
          { projectId },
          { projectId: null },
          { projectAppearances: { some: { projectId } } },
        ],
      },
      select: { id: true },
    });
    if (!ch) {
      return { ok: false, error: "Linked character not found in workspace" };
    }
  }

  if (params.storyElementId) {
    const se = await prisma.storyElement.findFirst({
      where: {
        id: params.storyElementId,
        projectId,
        deletedAt: null,
        project: { workspaceId },
      },
      select: { id: true },
    });
    if (!se) {
      return { ok: false, error: "Linked story element not found in project" };
    }
  }

  if (params.characterIds && params.characterIds.length > 0) {
    const uniqueIds = Array.from(new Set(params.characterIds.filter(Boolean)));
    if (uniqueIds.length > 0) {
      const valid = await prisma.character.count({
        where: {
          id: { in: uniqueIds },
          workspaceId,
          deletedAt: null,
        },
      });
      if (valid < uniqueIds.length) {
        return {
          ok: false,
          error: "One or more linked characters do not belong to workspace",
        };
      }
    }
  }

  return { ok: true };
}
