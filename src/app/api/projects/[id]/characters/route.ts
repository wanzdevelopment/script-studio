import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import {
  CharacterDevelopmentProfileSchema,
  CharacterPhysicalProfileSchema,
  CharacterPsychologicalProfileSchema,
} from "@/lib/story/templates";

const CreateCharacterSchema = z.object({
  linkExistingCharacterId: z.string().trim().optional(),
  name: z.string().trim().min(1).max(200).optional(),
  nickname: z.string().trim().max(120).optional().default(""),
  age: z.string().trim().max(60).optional().default(""),
  gender: z.string().trim().max(60).optional().default(""),
  occupation: z.string().trim().max(120).optional().default(""),
  role: z.string().trim().max(80).optional().default("supporting"),
  species: z.string().trim().max(80).optional().default(""),
  firstAppearance: z.string().trim().max(200).optional().default(""),
  isUniverseShared: z.boolean().optional().default(false),
  universeTag: z.string().trim().max(120).optional().default(""),
  physicalProfile: CharacterPhysicalProfileSchema.optional(),
  psychologicalProfile: CharacterPsychologicalProfileSchema.optional(),
  developmentProfile: CharacterDevelopmentProfileSchema.optional(),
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

    const [characters, universeCandidates] = await Promise.all([
      prisma.character.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          OR: [
            { projectId: project.id },
            { projectAppearances: { some: { projectId: project.id } } },
          ],
        },
        include: {
          sceneAppearances: {
            where: {
              scene: {
                deletedAt: null,
                screenplay: { projectId: project.id, deletedAt: null },
              },
            },
            include: {
              scene: {
                select: {
                  id: true,
                  sceneNumber: true,
                  heading: true,
                  screenplayId: true,
                },
              },
            },
          },
        },
        orderBy: [{ name: "asc" }],
      }),
      prisma.character.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          isUniverseShared: true,
          NOT: {
            OR: [
              { projectId: project.id },
              { projectAppearances: { some: { projectId: project.id } } },
            ],
          },
        },
        select: {
          id: true,
          name: true,
          role: true,
          universeTag: true,
        },
        orderBy: { name: "asc" },
      }),
    ]);

    // Also include speaking cues in this project's screenplays
    const projectScreenplays = await prisma.screenplay.findMany({
      where: { projectId: project.id, deletedAt: null },
      select: {
        id: true,
        elements: {
          where: { type: "character" },
          select: {
            content: true,
            sceneId: true,
            scene: {
              select: {
                id: true,
                sceneNumber: true,
                heading: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });

    const formatted = characters.map((c) => {
      const explicitScenes = c.sceneAppearances.map((sa) => sa.scene);
      const seenSceneIds = new Set(explicitScenes.map((s) => s.id));
      const upperName = c.name.trim().toUpperCase();

      for (const sp of projectScreenplays) {
        for (const el of sp.elements) {
          if (
            el.scene &&
            !el.scene.deletedAt &&
            !seenSceneIds.has(el.scene.id) &&
            el.content.trim().toUpperCase().startsWith(upperName)
          ) {
            seenSceneIds.add(el.scene.id);
            explicitScenes.push({
              id: el.scene.id,
              sceneNumber: el.scene.sceneNumber,
              heading: el.scene.heading,
              screenplayId: sp.id,
            });
          }
        }
      }

      return {
        ...c,
        physicalProfile: CharacterPhysicalProfileSchema.parse(
          safeJsonParse(c.physicalProfileJson, {})
        ),
        psychologicalProfile: CharacterPsychologicalProfileSchema.parse(
          safeJsonParse(c.psychologicalProfileJson, {})
        ),
        developmentProfile: CharacterDevelopmentProfileSchema.parse(
          safeJsonParse(c.developmentProfileJson, {})
        ),
        appearances: explicitScenes,
      };
    });

    return apiOk({
      characters: formatted,
      universeCharacters: universeCandidates,
    });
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
    const input = CreateCharacterSchema.parse(body);

    if (input.linkExistingCharacterId) {
      const target = await prisma.character.findFirst({
        where: {
          id: input.linkExistingCharacterId,
          workspaceId: workspace.id,
          deletedAt: null,
        },
      });
      if (!target) return apiError("Character not found", 404);

      await prisma.projectCharacter.upsert({
        where: {
          projectId_characterId: {
            projectId: project.id,
            characterId: target.id,
          },
        },
        update: {},
        create: {
          projectId: project.id,
          characterId: target.id,
          roleInProject: target.role,
        },
      });

      return apiOk({ character: target }, 201);
    }

    if (!input.name) {
      return apiError("Character name is required", 400);
    }

    const created = await prisma.$transaction(async (tx) => {
      const ch = await tx.character.create({
        data: {
          workspaceId: workspace.id,
          projectId: project.id,
          name: input.name!,
          nickname: input.nickname,
          age: input.age,
          gender: input.gender,
          occupation: input.occupation,
          role: input.role,
          species: input.species,
          firstAppearance: input.firstAppearance,
          isUniverseShared: input.isUniverseShared,
          universeTag: input.universeTag,
          physicalProfileJson: JSON.stringify(
            CharacterPhysicalProfileSchema.parse(input.physicalProfile ?? {})
          ),
          psychologicalProfileJson: JSON.stringify(
            CharacterPsychologicalProfileSchema.parse(
              input.psychologicalProfile ?? {}
            )
          ),
          developmentProfileJson: JSON.stringify(
            CharacterDevelopmentProfileSchema.parse(
              input.developmentProfile ?? {}
            )
          ),
        },
      });

      await tx.projectCharacter.create({
        data: {
          projectId: project.id,
          characterId: ch.id,
          roleInProject: input.role,
        },
      });

      return ch;
    });

    return apiOk({ character: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
