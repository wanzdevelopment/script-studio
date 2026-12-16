import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { RELATIONSHIP_TYPES } from "@/lib/story/templates";

const CreateRelationshipSchema = z.object({
  sourceCharacterId: z.string().trim().min(1),
  targetCharacterId: z.string().trim().min(1),
  relationshipType: z.enum(RELATIONSHIP_TYPES).default("custom"),
  customLabel: z.string().trim().max(120).optional().default(""),
  description: z.string().max(2000).optional().default(""),
  isBidirectional: z.boolean().optional().default(true),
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

    const relationships = await prisma.characterRelationship.findMany({
      where: {
        projectId: project.id,
        sourceCharacter: { deletedAt: null },
        targetCharacter: { deletedAt: null },
      },
      include: {
        sourceCharacter: { select: { id: true, name: true, role: true } },
        targetCharacter: { select: { id: true, name: true, role: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return apiOk({ relationships });
  } catch (err) {
    return handleApiError(err);
  }
}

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

    const body = await request.json();
    const input = CreateRelationshipSchema.parse(body);

    if (input.sourceCharacterId === input.targetCharacterId) {
      return apiError("Cannot relate a character to themselves", 400);
    }

    const chars = await prisma.character.findMany({
      where: {
        id: { in: [input.sourceCharacterId, input.targetCharacterId] },
        workspaceId: workspace.id,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (chars.length < 2) {
      return apiError("Characters not found", 404);
    }

    const relationship = await prisma.characterRelationship.create({
      data: {
        projectId: project.id,
        sourceCharacterId: input.sourceCharacterId,
        targetCharacterId: input.targetCharacterId,
        relationshipType: input.relationshipType,
        customLabel: input.customLabel,
        description: input.description,
        isBidirectional: input.isBidirectional,
      },
      include: {
        sourceCharacter: { select: { id: true, name: true, role: true } },
        targetCharacter: { select: { id: true, name: true, role: true } },
      },
    });

    return apiOk({ relationship }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
