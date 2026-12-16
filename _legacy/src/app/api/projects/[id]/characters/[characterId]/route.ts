import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  CharacterDevelopmentProfileSchema,
  CharacterPhysicalProfileSchema,
  CharacterPsychologicalProfileSchema,
} from "@/lib/story/templates";

const UpdateCharacterSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  nickname: z.string().trim().max(120).optional(),
  age: z.string().trim().max(60).optional(),
  gender: z.string().trim().max(60).optional(),
  occupation: z.string().trim().max(120).optional(),
  role: z.string().trim().max(80).optional(),
  species: z.string().trim().max(80).optional(),
  firstAppearance: z.string().trim().max(200).optional(),
  avatarAttachmentId: z.string().nullable().optional(),
  isUniverseShared: z.boolean().optional(),
  universeTag: z.string().trim().max(120).optional(),
  physicalProfile: CharacterPhysicalProfileSchema.optional(),
  psychologicalProfile: CharacterPsychologicalProfileSchema.optional(),
  developmentProfile: CharacterDevelopmentProfileSchema.optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; characterId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, characterId } = await context.params;

    const existing = await prisma.character.findFirst({
      where: {
        id: characterId,
        workspaceId: workspace.id,
        deletedAt: null,
        OR: [
          { projectId: id },
          { projectAppearances: { some: { projectId: id } } },
        ],
      },
    });
    if (!existing) return apiError("Character not found", 404);

    const body = await request.json();
    const input = UpdateCharacterSchema.parse(body);

    if (input.avatarAttachmentId) {
      const att = await prisma.attachment.findFirst({
        where: { id: input.avatarAttachmentId, workspaceId: workspace.id },
        select: { id: true },
      });
      if (!att) return apiError("Attachment not found", 404);
    }

    const updated = await prisma.character.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.nickname !== undefined ? { nickname: input.nickname } : {}),
        ...(input.age !== undefined ? { age: input.age } : {}),
        ...(input.gender !== undefined ? { gender: input.gender } : {}),
        ...(input.occupation !== undefined
          ? { occupation: input.occupation }
          : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.species !== undefined ? { species: input.species } : {}),
        ...(input.firstAppearance !== undefined
          ? { firstAppearance: input.firstAppearance }
          : {}),
        ...(input.avatarAttachmentId !== undefined
          ? { avatarAttachmentId: input.avatarAttachmentId }
          : {}),
        ...(input.isUniverseShared !== undefined
          ? { isUniverseShared: input.isUniverseShared }
          : {}),
        ...(input.universeTag !== undefined
          ? { universeTag: input.universeTag }
          : {}),
        ...(input.physicalProfile !== undefined
          ? { physicalProfileJson: JSON.stringify(input.physicalProfile) }
          : {}),
        ...(input.psychologicalProfile !== undefined
          ? {
              psychologicalProfileJson: JSON.stringify(
                input.psychologicalProfile
              ),
            }
          : {}),
        ...(input.developmentProfile !== undefined
          ? {
              developmentProfileJson: JSON.stringify(input.developmentProfile),
            }
          : {}),
      },
    });

    return apiOk({ character: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; characterId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, characterId } = await context.params;

    const existing = await prisma.character.findFirst({
      where: {
        id: characterId,
        workspaceId: workspace.id,
        deletedAt: null,
        OR: [
          { projectId: id },
          { projectAppearances: { some: { projectId: id } } },
        ],
      },
      include: { projectAppearances: true },
    });
    if (!existing) return apiError("Character not found", 404);

    // If shared across multiple projects and not solely owned here, unlink from this project
    const otherLinks = existing.projectAppearances.filter(
      (pa) => pa.projectId !== id
    );
    if (otherLinks.length > 0 && existing.projectId !== id) {
      await prisma.projectCharacter.deleteMany({
        where: { projectId: id, characterId: existing.id },
      });
      return apiOk({ unlinked: true });
    }

    await prisma.character.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
