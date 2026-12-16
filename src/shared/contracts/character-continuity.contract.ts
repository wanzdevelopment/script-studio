import { z } from "zod";
import {
  CHARACTER_ROLES,
  CharacterDevelopmentProfileSchema,
  CharacterPhysicalProfileSchema,
  CharacterPsychologicalProfileSchema,
  CONTINUITY_CATEGORIES,
  CONTINUITY_SEVERITIES,
  CONTINUITY_STATUSES,
  RELATIONSHIP_TYPES,
  type CharacterDevelopmentProfile,
  type CharacterPhysicalProfile,
  type CharacterPsychologicalProfile,
  type ContinuityCategory,
  type ContinuitySeverity,
  type ContinuityStatus,
  type RelationshipType,
} from "@shared/domain/story-templates";

// ─────────────────────────────────────────────
// Character & Relationship Contracts
// ─────────────────────────────────────────────

export const ListProjectCharactersInputSchema = z.object({
  projectId: z.string().trim().min(1),
});
export type ListProjectCharactersInput = z.input<
  typeof ListProjectCharactersInputSchema
>;

export const CreateCharacterInputSchema = z
  .object({
    projectId: z.string().trim().min(1),
    linkExistingCharacterId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1).max(160).optional(),
    nickname: z.string().trim().max(120).optional().default(""),
    role: z.string().trim().max(80).optional().default("supporting"),
    age: z.string().trim().max(60).optional().default(""),
    gender: z.string().trim().max(60).optional().default(""),
    occupation: z.string().trim().max(160).optional().default(""),
    isUniverseShared: z.boolean().optional().default(false),
    universeTag: z.string().trim().max(120).optional().default(""),
  })
  .refine(
    (data) => Boolean(data.linkExistingCharacterId || (data.name && data.name.trim().length > 0)),
    { message: "Either character name or linkExistingCharacterId is required." }
  );
export type CreateCharacterInput = z.input<typeof CreateCharacterInputSchema>;

export const UpdateCharacterInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(160).optional(),
  nickname: z.string().trim().max(120).optional(),
  age: z.string().trim().max(60).optional(),
  gender: z.string().trim().max(60).optional(),
  occupation: z.string().trim().max(160).optional(),
  role: z.string().trim().max(80).optional(),
  species: z.string().trim().max(120).optional(),
  firstAppearance: z.string().trim().max(200).optional(),
  avatarAttachmentId: z.string().trim().min(1).nullable().optional(),
  isUniverseShared: z.boolean().optional(),
  universeTag: z.string().trim().max(120).optional(),
  physicalProfile: CharacterPhysicalProfileSchema.optional(),
  psychologicalProfile: CharacterPsychologicalProfileSchema.optional(),
  developmentProfile: CharacterDevelopmentProfileSchema.optional(),
});
export type UpdateCharacterInput = z.input<typeof UpdateCharacterInputSchema>;

export const DeleteCharacterInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
});
export type DeleteCharacterInput = z.input<typeof DeleteCharacterInputSchema>;

export const SyncSceneCharacterLinksInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  sceneId: z.string().trim().min(1),
  characterIds: z.array(z.string().trim().min(1)).max(200),
});
export type SyncSceneCharacterLinksInput = z.input<
  typeof SyncSceneCharacterLinksInputSchema
>;

export const CreateRelationshipInputSchema = z
  .object({
    projectId: z.string().trim().min(1),
    sourceCharacterId: z.string().trim().min(1),
    targetCharacterId: z.string().trim().min(1),
    relationshipType: z.enum(RELATIONSHIP_TYPES).optional().default("friendship"),
    customLabel: z.string().trim().max(120).optional().default(""),
    description: z.string().trim().max(2000).optional().default(""),
    isBidirectional: z.boolean().optional().default(true),
  })
  .refine((v) => v.sourceCharacterId !== v.targetCharacterId, {
    message: "Source and target character must be different.",
  });
export type CreateRelationshipInput = z.input<
  typeof CreateRelationshipInputSchema
>;

export const UpdateRelationshipInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  relationshipType: z.enum(RELATIONSHIP_TYPES).optional(),
  customLabel: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  isBidirectional: z.boolean().optional(),
});
export type UpdateRelationshipInput = z.input<
  typeof UpdateRelationshipInputSchema
>;

export const DeleteRelationshipInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
});
export type DeleteRelationshipInput = z.input<
  typeof DeleteRelationshipInputSchema
>;

// ─────────────────────────────────────────────
// Continuity Contracts
// ─────────────────────────────────────────────

export const ListContinuityInputSchema = z.object({
  projectId: z.string().trim().min(1),
  status: z.enum(CONTINUITY_STATUSES).optional(),
  category: z.enum(CONTINUITY_CATEGORIES).optional(),
  severity: z.enum(CONTINUITY_SEVERITIES).optional(),
  characterId: z.string().trim().min(1).optional(),
  episodeId: z.string().trim().min(1).optional(),
});
export type ListContinuityInput = z.input<typeof ListContinuityInputSchema>;

export const CreateContinuityEntryInputSchema = z.object({
  projectId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200),
  details: z.string().trim().max(10000).optional().default(""),
  category: z.enum(CONTINUITY_CATEGORIES).optional().default("prop"),
  status: z.enum(CONTINUITY_STATUSES).optional().default("open"),
  severity: z.enum(CONTINUITY_SEVERITIES).optional().default("medium"),
  seasonId: z.string().trim().min(1).nullable().optional(),
  episodeId: z.string().trim().min(1).nullable().optional(),
  sceneId: z.string().trim().min(1).nullable().optional(),
  characterId: z.string().trim().min(1).nullable().optional(),
});
export type CreateContinuityEntryInput = z.input<
  typeof CreateContinuityEntryInputSchema
>;

export const UpdateContinuityEntryInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  details: z.string().trim().max(10000).optional(),
  category: z.enum(CONTINUITY_CATEGORIES).optional(),
  status: z.enum(CONTINUITY_STATUSES).optional(),
  severity: z.enum(CONTINUITY_SEVERITIES).optional(),
  seasonId: z.string().trim().min(1).nullable().optional(),
  episodeId: z.string().trim().min(1).nullable().optional(),
  sceneId: z.string().trim().min(1).nullable().optional(),
  characterId: z.string().trim().min(1).nullable().optional(),
});
export type UpdateContinuityEntryInput = z.input<
  typeof UpdateContinuityEntryInputSchema
>;

export const DeleteContinuityEntryInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
});
export type DeleteContinuityEntryInput = z.input<
  typeof DeleteContinuityEntryInputSchema
>;

export const CheckContinuityWarningsInputSchema = z.object({
  projectId: z.string().trim().min(1),
});
export type CheckContinuityWarningsInput = z.input<
  typeof CheckContinuityWarningsInputSchema
>;

// ─────────────────────────────────────────────
// Response DTOs
// ─────────────────────────────────────────────

export interface CharacterAppearanceDto {
  sceneId: string;
  sceneNumber: string;
  heading: string;
  screenplayId: string;
  screenplayTitle: string;
  episodeId: string | null;
}

export interface CharacterDetailDto {
  id: string;
  ownerProjectId: string | null;
  isLinkedFromOtherProject: boolean;
  name: string;
  nickname: string;
  age: string;
  gender: string;
  occupation: string;
  role: string;
  species: string;
  firstAppearance: string;
  avatarAttachmentId: string | null;
  avatarAssetUrl: string | null;
  isUniverseShared: boolean;
  universeTag: string;
  physicalProfile: CharacterPhysicalProfile;
  psychologicalProfile: CharacterPsychologicalProfile;
  developmentProfile: CharacterDevelopmentProfile;
  appearances: CharacterAppearanceDto[];
  updatedAt: string;
}

export interface UniverseCharacterCandidateDto {
  id: string;
  name: string;
  role: string;
  universeTag: string;
  ownerProjectId: string | null;
}

export interface CharacterRelationshipDto {
  id: string;
  projectId: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  relationshipType: RelationshipType;
  customLabel: string;
  description: string;
  isBidirectional: boolean;
  sourceCharacter: { id: string; name: string; role: string };
  targetCharacter: { id: string; name: string; role: string };
  updatedAt: string;
}

export interface ProjectCharactersHubDto {
  projectId: string;
  characters: CharacterDetailDto[];
  universeCharacters: UniverseCharacterCandidateDto[];
  relationships: CharacterRelationshipDto[];
}

export interface ContinuityEntryDto {
  id: string;
  projectId: string;
  seasonId: string | null;
  episodeId: string | null;
  sceneId: string | null;
  characterId: string | null;
  category: ContinuityCategory;
  title: string;
  details: string;
  status: ContinuityStatus;
  severity: ContinuitySeverity;
  resolvedAt: string | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
  episodeTitle: string | null;
  sceneNumber: string | null;
  sceneHeading: string | null;
  characterName: string | null;
  updatedAt: string;
}

export interface ContinuityMatrixCellDto {
  refId: string;
  sceneCount: number;
  openIssueCount: number;
}

export interface ContinuityMatrixRowDto {
  characterId: string;
  characterName: string;
  role: string;
  cells: ContinuityMatrixCellDto[];
}

export interface ContinuityHubDto {
  projectId: string;
  entries: ContinuityEntryDto[];
  summary: {
    total: number;
    open: number;
    inReview: number;
    resolved: number;
    highOrCriticalOpen: number;
  };
  matrixColumns: Array<{
    refId: string;
    label: string;
    kind: "episode" | "scene";
  }>;
  matrixRows: ContinuityMatrixRowDto[];
  lookups: {
    seasons: Array<{ id: string; seasonNumber: number; title: string }>;
    episodes: Array<{
      id: string;
      seasonId: string;
      episodeNumber: number;
      title: string;
    }>;
    scenes: Array<{
      id: string;
      screenplayId: string;
      sceneNumber: string;
      heading: string;
    }>;
    characters: Array<{ id: string; name: string; role: string }>;
  };
}

export interface ContinuityWarningDto {
  code:
    | "UNREGISTERED_SPEAKER"
    | "OPEN_HIGH_SEVERITY"
    | "TIMELINE_ORDER_SHIFT";
  severity: ContinuitySeverity;
  title: string;
  description: string;
  characterName?: string;
  sceneId?: string;
  entryId?: string;
}

export { CHARACTER_ROLES };
