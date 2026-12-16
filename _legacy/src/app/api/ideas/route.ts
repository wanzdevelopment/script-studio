import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { loadEntityTagsMap, syncEntityTags } from "@/lib/story/tags";

const CreateIdeaSchema = z.object({
  title: z.string().trim().min(1).max(200),
  coreConcept: z.string().max(10000).optional().default(""),
  inspiration: z.string().max(4000).optional().default(""),
  genre: z.string().trim().max(120).optional().default(""),
  theme: z.string().trim().max(500).optional().default(""),
  category: z.string().trim().max(80).optional().default("general"),
  notes: z.string().max(20000).optional().default(""),
  isFavorite: z.boolean().optional().default(false),
  projectId: z.string().trim().nullable().optional(),
  tags: z.array(z.string()).optional().default([]),
});

export async function GET(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const { searchParams } = new URL(request.url);

    const q = (searchParams.get("q") || "").trim();
    const category = searchParams.get("category") || "";
    const favorite = searchParams.get("favorite") === "true";
    const tag = (searchParams.get("tag") || "").trim();

    const ideas = await prisma.idea.findMany({
      where: {
        workspaceId: workspace.id,
        deletedAt: null,
        ...(category && category !== "all" ? { category } : {}),
        ...(favorite ? { isFavorite: true } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q } },
                { coreConcept: { contains: q } },
                { inspiration: { contains: q } },
                { genre: { contains: q } },
                { theme: { contains: q } },
                { notes: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: [{ isFavorite: "desc" }, { updatedAt: "desc" }],
    });

    const tagsMap = await loadEntityTagsMap(
      workspace.id,
      "idea",
      ideas.map((i) => i.id)
    );

    const enriched = ideas
      .map((i) => ({
        ...i,
        tags: tagsMap.get(i.id) ?? [],
      }))
      .filter((i) =>
        tag && tag !== "all" ? i.tags.includes(tag) : true
      );

    return apiOk({ ideas: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const body = await request.json();
    const input = CreateIdeaSchema.parse(body);

    if (input.projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: input.projectId, workspaceId: workspace.id, deletedAt: null },
        select: { id: true },
      });
      if (!proj) return apiError("Project not found", 404);
    }

    const idea = await prisma.idea.create({
      data: {
        workspaceId: workspace.id,
        projectId: input.projectId || null,
        title: input.title,
        coreConcept: input.coreConcept,
        inspiration: input.inspiration,
        genre: input.genre,
        theme: input.theme,
        category: input.category,
        notes: input.notes,
        isFavorite: input.isFavorite,
      },
    });

    const tags = await syncEntityTags(workspace.id, "idea", idea.id, input.tags);

    return apiOk({ idea: { ...idea, tags } }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
