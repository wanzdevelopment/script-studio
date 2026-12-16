import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { STORY_ELEMENT_CATEGORIES } from "@/lib/story/templates";

const CreateElementSchema = z.object({
  category: z.enum(STORY_ELEMENT_CATEGORIES).default("worldbuilding"),
  title: z.string().trim().min(1).max(200),
  summary: z.string().max(1000).optional().default(""),
  content: z.string().max(30000).optional().default(""),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!project) return apiError("Project not found", 404);

    let storyBible = await prisma.storyBible.findUnique({
      where: { projectId: project.id },
      select: { id: true },
    });
    if (!storyBible) {
      storyBible = await prisma.storyBible.create({
        data: { projectId: project.id },
        select: { id: true },
      });
    }

    const body = await request.json();
    const input = CreateElementSchema.parse(body);

    const count = await prisma.storyElement.count({
      where: { projectId: project.id, deletedAt: null },
    });

    const element = await prisma.storyElement.create({
      data: {
        storyBibleId: storyBible.id,
        projectId: project.id,
        category: input.category,
        title: input.title,
        summary: input.summary,
        content: input.content,
        sortOrder: count,
      },
    });

    return apiOk({ element }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
