import { apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const { workspace } = await requireAuth();

    const [allActiveProjects, recentDocuments] = await Promise.all([
      prisma.project.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          isArchived: false,
        },
        include: {
          screenplays: {
            where: { deletedAt: null },
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              wordCount: true,
              pageCount: true,
              sceneCount: true,
            },
          },
          _count: {
            select: {
              documents: { where: { deletedAt: null, isArchived: false } },
              seasons: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.document.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          isArchived: false,
        },
        include: {
          project: {
            select: { id: true, title: true },
          },
        },
        orderBy: [{ lastOpenedAt: "desc" }, { updatedAt: "desc" }],
        take: 8,
      }),
    ]);

    const mappedProjects = allActiveProjects.map((p) => {
      const totalWords = p.screenplays.reduce((sum, s) => sum + s.wordCount, 0);
      const totalPages = p.screenplays.reduce((sum, s) => sum + s.pageCount, 0);
      const totalScenes = p.screenplays.reduce((sum, s) => sum + s.sceneCount, 0);
      return {
        id: p.id,
        title: p.title,
        projectType: p.projectType,
        genre: p.genre,
        logline: p.logline,
        status: p.status,
        scriptFormat: p.scriptFormat,
        writingLanguage: p.writingLanguage,
        coverImageAttachmentId: p.coverImageAttachmentId,
        lastOpenedAt: p.lastOpenedAt,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        primaryScreenplayId: p.screenplays[0]?.id ?? null,
        stats: {
          screenplayCount: p.screenplays.length,
          totalWords,
          totalPages,
          totalScenes,
          documentCount: p._count.documents,
          seasonCount: p._count.seasons,
        },
      };
    });

    const recentProjects = [...mappedProjects]
      .sort((a, b) => {
        const aTime = new Date(a.lastOpenedAt ?? a.updatedAt).getTime();
        const bTime = new Date(b.lastOpenedAt ?? b.updatedAt).getTime();
        return bTime - aTime;
      })
      .slice(0, 6);

    const activeProjects = mappedProjects
      .filter((p) =>
        ["in_development", "drafting", "revising"].includes(p.status)
      )
      .slice(0, 6);

    const newestProjects = [...mappedProjects]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 6);

    const totalDocumentsCount = await prisma.document.count({
      where: {
        workspaceId: workspace.id,
        deletedAt: null,
        isArchived: false,
      },
    });

    return apiOk({
      summary: {
        totalActiveProjects: mappedProjects.length,
        totalDocuments: totalDocumentsCount,
      },
      recentProjects,
      activeProjects,
      newestProjects,
      recentDocuments,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
