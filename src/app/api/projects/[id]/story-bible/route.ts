import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { StoryBibleCustomSectionSchema } from "@/lib/story/templates";

const UpdateStoryBibleSchema = z.object({
  worldOverview: z.string().max(20000).optional(),
  spatialSetting: z.string().max(10000).optional(),
  temporalSetting: z.string().max(10000).optional(),
  history: z.string().max(20000).optional(),
  worldRules: z.string().max(20000).optional(),
  culture: z.string().max(15000).optional(),
  society: z.string().max(15000).optional(),
  politics: z.string().max(15000).optional(),
  scienceTech: z.string().max(15000).optional(),
  specialLaws: z.string().max(15000).optional(),
  mainTheme: z.string().max(5000).optional(),
  subThemes: z.string().max(10000).optional(),
  message: z.string().max(10000).optional(),
  ideologicalConflict: z.string().max(10000).optional(),
  storyRules: z.string().max(15000).optional(),
  powerLimits: z.string().max(15000).optional(),
  supernaturalLaws: z.string().max(15000).optional(),
  specialConditions: z.string().max(15000).optional(),
  nonNegotiableCanon: z.string().max(20000).optional(),
  customSections: z.array(StoryBibleCustomSectionSchema).optional(),
});

export async function GET(
  _request: Request,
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
    });
    if (!storyBible) {
      storyBible = await prisma.storyBible.create({
        data: { projectId: project.id },
      });
    }

    const elements = await prisma.storyElement.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return apiOk({ storyBible, elements });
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

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!project) return apiError("Project not found", 404);

    const body = await request.json();
    const input = UpdateStoryBibleSchema.parse(body);

    const { customSections, ...scalarFields } = input;

    const storyBible = await prisma.storyBible.upsert({
      where: { projectId: project.id },
      create: {
        projectId: project.id,
        ...scalarFields,
        ...(customSections !== undefined
          ? { customSectionsJson: JSON.stringify(customSections) }
          : {}),
      },
      update: {
        ...scalarFields,
        ...(customSections !== undefined
          ? { customSectionsJson: JSON.stringify(customSections) }
          : {}),
      },
    });

    return apiOk({ storyBible });
  } catch (err) {
    return handleApiError(err);
  }
}
