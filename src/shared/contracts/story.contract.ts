import { z } from "zod";
import { PROJECT_TYPES, SCRIPT_FORMATS, STRUCTURE_TYPES } from "@shared/domain/enums";
import {
  STORY_ARC_STATUSES,
  STORY_ARC_TYPES,
  STORY_ELEMENT_CATEGORIES,
  StoryBibleCustomSectionSchema,
  StoryStructureSectionSchema,
  SYNOPSIS_SLOTS,
  type StoryBibleCustomSection,
  type StoryStructureSection,
  type SynopsisSlot,
} from "@shared/domain/story-templates";
import type { DocumentVersionDto } from "@shared/contracts/document.contract";

// --- Ideas ---
export const ListIdeasInputSchema = z
  .object({
    q: z.string().trim().max(200).optional(),
    category: z.string().trim().optional(),
    favoriteOnly: z.boolean().optional().default(false),
    projectId: z.string().trim().optional(),
  })
  .optional();
export type ListIdeasInput = z.input<typeof ListIdeasInputSchema>;

export const CreateIdeaInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  coreConcept: z.string().max(10000).optional().default(""),
  inspiration: z.string().max(4000).optional().default(""),
  genre: z.string().trim().max(120).optional().default(""),
  theme: z.string().max(2000).optional().default(""),
  notes: z.string().max(20000).optional().default(""),
  category: z.string().trim().max(80).optional().default("general"),
  isFavorite: z.boolean().optional().default(false),
  projectId: z.string().trim().nullable().optional(),
});
export type CreateIdeaInput = z.input<typeof CreateIdeaInputSchema>;

export const UpdateIdeaInputSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  coreConcept: z.string().max(10000).optional(),
  inspiration: z.string().max(4000).optional(),
  genre: z.string().trim().max(120).optional(),
  theme: z.string().max(2000).optional(),
  notes: z.string().max(20000).optional(),
  category: z.string().trim().max(80).optional(),
  isFavorite: z.boolean().optional(),
  projectId: z.string().trim().nullable().optional(),
});
export type UpdateIdeaInput = z.input<typeof UpdateIdeaInputSchema>;

export const EntityIdInputSchema = z.object({
  id: z.string().trim().min(1),
});

export const ProjectScopedEntityDeleteInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
});

export const ProjectIdOnlySchema = z.object({
  projectId: z.string().trim().min(1),
});

export const ConvertIdeaInputSchema = z.object({
  id: z.string().trim().min(1),
  projectType: z.enum(PROJECT_TYPES).default("feature_film"),
  scriptFormat: z.enum(SCRIPT_FORMATS).optional(),
});
export type ConvertIdeaInput = z.input<typeof ConvertIdeaInputSchema>;

export interface IdeaDto {
  id: string;
  workspaceId: string;
  projectId: string | null;
  projectTitle: string | null;
  title: string;
  coreConcept: string;
  inspiration: string;
  genre: string;
  theme: string;
  notes: string;
  isFavorite: boolean;
  category: string;
  convertedProjectId: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Logline & Synopsis ---
export const SaveSynopsisSlotInputSchema = z.object({
  projectId: z.string().trim().min(1),
  slot: z.enum(SYNOPSIS_SLOTS),
  content: z.string().max(200000).optional(),
  createVersion: z.boolean().optional().default(false),
  versionLabel: z.string().trim().max(120).optional(),
  restoreVersionId: z.string().trim().optional(),
});
export type SaveSynopsisSlotInput = z.input<typeof SaveSynopsisSlotInputSchema>;

export interface SynopsisSlotDto {
  slot: SynopsisSlot;
  documentId: string;
  content: string;
  currentRevision: number;
  updatedAt: string;
  versions: DocumentVersionDto[];
}

// --- Story Bible & Elements ---
export const UpdateStoryBibleInputSchema = z.object({
  projectId: z.string().trim().min(1),
  worldOverview: z.string().max(20000).optional(),
  spatialSetting: z.string().max(20000).optional(),
  temporalSetting: z.string().max(20000).optional(),
  history: z.string().max(20000).optional(),
  worldRules: z.string().max(20000).optional(),
  culture: z.string().max(20000).optional(),
  society: z.string().max(20000).optional(),
  politics: z.string().max(20000).optional(),
  scienceTech: z.string().max(20000).optional(),
  specialLaws: z.string().max(20000).optional(),
  mainTheme: z.string().max(20000).optional(),
  subThemes: z.string().max(20000).optional(),
  message: z.string().max(20000).optional(),
  ideologicalConflict: z.string().max(20000).optional(),
  storyRules: z.string().max(20000).optional(),
  powerLimits: z.string().max(20000).optional(),
  supernaturalLaws: z.string().max(20000).optional(),
  specialConditions: z.string().max(20000).optional(),
  nonNegotiableCanon: z.string().max(20000).optional(),
  customSections: z.array(StoryBibleCustomSectionSchema).optional(),
});
export type UpdateStoryBibleInput = z.input<typeof UpdateStoryBibleInputSchema>;

export interface StoryBibleDto {
  id: string;
  projectId: string;
  worldOverview: string;
  spatialSetting: string;
  temporalSetting: string;
  history: string;
  worldRules: string;
  culture: string;
  society: string;
  politics: string;
  scienceTech: string;
  specialLaws: string;
  mainTheme: string;
  subThemes: string;
  message: string;
  ideologicalConflict: string;
  storyRules: string;
  powerLimits: string;
  supernaturalLaws: string;
  specialConditions: string;
  nonNegotiableCanon: string;
  customSections: StoryBibleCustomSection[];
  updatedAt: string;
}

export const CreateStoryElementInputSchema = z.object({
  projectId: z.string().trim().min(1),
  category: z.enum(STORY_ELEMENT_CATEGORIES).default("worldbuilding"),
  title: z.string().trim().min(1).max(200),
  summary: z.string().max(2000).optional().default(""),
  content: z.string().max(50000).optional().default(""),
  sortOrder: z.number().int().optional(),
});
export type CreateStoryElementInput = z.input<
  typeof CreateStoryElementInputSchema
>;

export const UpdateStoryElementInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  category: z.enum(STORY_ELEMENT_CATEGORIES).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().max(2000).optional(),
  content: z.string().max(50000).optional(),
  sortOrder: z.number().int().optional(),
});
export type UpdateStoryElementInput = z.input<
  typeof UpdateStoryElementInputSchema
>;

export interface StoryElementDto {
  id: string;
  storyBibleId: string;
  projectId: string;
  category: string;
  title: string;
  summary: string;
  content: string;
  sortOrder: number;
  updatedAt: string;
}

// --- Story Arcs ---
export const CreateStoryArcInputSchema = z.object({
  projectId: z.string().trim().min(1),
  seasonId: z.string().trim().nullable().optional(),
  characterId: z.string().trim().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  arcType: z.enum(STORY_ARC_TYPES).default("main"),
  summary: z.string().max(10000).optional().default(""),
  startingState: z.string().max(4000).optional().default(""),
  turningPoint: z.string().max(4000).optional().default(""),
  endingState: z.string().max(4000).optional().default(""),
  status: z.enum(STORY_ARC_STATUSES).default("planned"),
});
export type CreateStoryArcInput = z.input<typeof CreateStoryArcInputSchema>;

export const UpdateStoryArcInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  seasonId: z.string().trim().nullable().optional(),
  characterId: z.string().trim().nullable().optional(),
  title: z.string().trim().min(1).max(200).optional(),
  arcType: z.enum(STORY_ARC_TYPES).optional(),
  summary: z.string().max(10000).optional(),
  startingState: z.string().max(4000).optional(),
  turningPoint: z.string().max(4000).optional(),
  endingState: z.string().max(4000).optional(),
  status: z.enum(STORY_ARC_STATUSES).optional(),
  sortOrder: z.number().int().optional(),
});
export type UpdateStoryArcInput = z.input<typeof UpdateStoryArcInputSchema>;

export interface StoryArcDto {
  id: string;
  projectId: string;
  seasonId: string | null;
  characterId: string | null;
  title: string;
  arcType: string;
  summary: string;
  startingState: string;
  turningPoint: string;
  endingState: string;
  status: string;
  sortOrder: number;
  updatedAt: string;
}

// --- Story Structures ---
export const CreateStructureInputSchema = z.object({
  projectId: z.string().trim().min(1),
  episodeId: z.string().trim().nullable().optional(),
  templateType: z.enum(STRUCTURE_TYPES).default("three_act"),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional().default(""),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  sections: z.array(StoryStructureSectionSchema).optional(),
});
export type CreateStructureInput = z.input<typeof CreateStructureInputSchema>;

export const UpdateStructureInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  sections: z.array(StoryStructureSectionSchema).optional(),
});
export type UpdateStructureInput = z.input<typeof UpdateStructureInputSchema>;

export interface StoryStructureDto {
  id: string;
  projectId: string;
  episodeId: string | null;
  templateType: string;
  name: string;
  description: string;
  sections: StoryStructureSection[];
  updatedAt: string;
}

// --- Story Beats ---
export const CreateBeatInputSchema = z.object({
  projectId: z.string().trim().min(1),
  storyStructureId: z.string().trim().nullable().optional(),
  storyArcId: z.string().trim().nullable().optional(),
  episodeId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  sectionKey: z.string().trim().max(80).optional().default(""),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000).optional().default(""),
  storyFunction: z.string().max(2000).optional().default(""),
  conflict: z.string().max(2000).optional().default(""),
  emotionalChange: z.string().max(2000).optional().default(""),
  characterIds: z.array(z.string()).optional().default([]),
});
export type CreateBeatInput = z.input<typeof CreateBeatInputSchema>;

export const UpdateBeatInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  storyStructureId: z.string().trim().nullable().optional(),
  storyArcId: z.string().trim().nullable().optional(),
  episodeId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  sectionKey: z.string().trim().max(80).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(10000).optional(),
  storyFunction: z.string().max(2000).optional(),
  conflict: z.string().max(2000).optional(),
  emotionalChange: z.string().max(2000).optional(),
  characterIds: z.array(z.string()).optional(),
});
export type UpdateBeatInput = z.input<typeof UpdateBeatInputSchema>;

export const ReorderBeatsInputSchema = z.object({
  projectId: z.string().trim().min(1),
  orderedBeatIds: z.array(z.string().trim().min(1)).min(1),
  sectionKeyById: z.record(z.string(), z.string()).optional(),
});
export type ReorderBeatsInput = z.input<typeof ReorderBeatsInputSchema>;

export interface StoryBeatDto {
  id: string;
  projectId: string;
  storyStructureId: string | null;
  storyArcId: string | null;
  episodeId: string | null;
  sceneId: string | null;
  sectionKey: string;
  title: string;
  description: string;
  storyFunction: string;
  conflict: string;
  emotionalChange: string;
  characterIds: string[];
  sortOrder: number;
  updatedAt: string;
}

// --- Timeline Events ---
export const CreateTimelineEventInputSchema = z.object({
  projectId: z.string().trim().min(1),
  episodeId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000).optional().default(""),
  storyDateLabel: z.string().trim().max(160).optional().default(""),
  chronologyOrder: z.number().int().optional(),
  narrativeOrder: z.number().int().optional(),
  location: z.string().trim().max(200).optional().default(""),
  characterIds: z.array(z.string()).optional().default([]),
  storylineTrack: z.string().trim().max(120).optional().default("main"),
  notes: z.string().max(10000).optional().default(""),
});
export type CreateTimelineEventInput = z.input<
  typeof CreateTimelineEventInputSchema
>;

export const UpdateTimelineEventInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  episodeId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(10000).optional(),
  storyDateLabel: z.string().trim().max(160).optional(),
  chronologyOrder: z.number().int().optional(),
  narrativeOrder: z.number().int().optional(),
  location: z.string().trim().max(200).optional(),
  characterIds: z.array(z.string()).optional(),
  storylineTrack: z.string().trim().max(120).optional(),
  notes: z.string().max(10000).optional(),
});
export type UpdateTimelineEventInput = z.input<
  typeof UpdateTimelineEventInputSchema
>;

export interface TimelineEventDto {
  id: string;
  projectId: string;
  episodeId: string | null;
  sceneId: string | null;
  title: string;
  description: string;
  storyDateLabel: string;
  chronologyOrder: number;
  narrativeOrder: number;
  location: string;
  characterIds: string[];
  storylineTrack: string;
  notes: string;
  updatedAt: string;
}

// --- Notes ---
export const CreateNoteInputSchema = z.object({
  projectId: z.string().trim().min(1),
  episodeId: z.string().trim().nullable().optional(),
  characterId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  storyElementId: z.string().trim().nullable().optional(),
  title: z.string().trim().min(1).max(200),
  content: z.string().max(50000).optional().default(""),
  chapterOrAct: z.string().trim().max(120).optional().default(""),
  sourceUrl: z.string().trim().max(500).optional().default(""),
  sourceCitation: z.string().trim().max(500).optional().default(""),
  category: z.string().trim().max(80).optional().default("general"),
  tags: z.array(z.string().trim().min(1).max(60)).optional().default([]),
});
export type CreateNoteInput = z.input<typeof CreateNoteInputSchema>;

export const UpdateNoteInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  episodeId: z.string().trim().nullable().optional(),
  characterId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  storyElementId: z.string().trim().nullable().optional(),
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(50000).optional(),
  chapterOrAct: z.string().trim().max(120).optional(),
  sourceUrl: z.string().trim().max(500).optional(),
  sourceCitation: z.string().trim().max(500).optional(),
  category: z.string().trim().max(80).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).optional(),
});
export type UpdateNoteInput = z.input<typeof UpdateNoteInputSchema>;

export interface NoteDto {
  id: string;
  workspaceId: string;
  projectId: string | null;
  episodeId: string | null;
  characterId: string | null;
  sceneId: string | null;
  storyElementId: string | null;
  title: string;
  content: string;
  chapterOrAct: string;
  sourceUrl: string;
  sourceCitation: string;
  category: string;
  tags: string[];
  updatedAt: string;
}

export interface StoryHubOverviewDto {
  project: {
    id: string;
    title: string;
    projectType: string;
    logline: string;
  };
  synopsisSlots: SynopsisSlotDto[];
  storyBible: StoryBibleDto;
  storyElements: StoryElementDto[];
  storyArcs: StoryArcDto[];
  structures: StoryStructureDto[];
  beats: StoryBeatDto[];
  timelineEvents: TimelineEventDto[];
  notes: NoteDto[];
  sceneOptions: Array<{ id: string; sceneNumber: string; heading: string }>;
  episodeOptions: Array<{ id: string; episodeNumber: number; title: string }>;
  seasonOptions: Array<{ id: string; seasonNumber: number; title: string }>;
  characterOptions: Array<{ id: string; name: string }>;
}
