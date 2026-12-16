import { z } from "zod";
import {
  DUAL_DIALOGUE_SIDES,
  REVISION_COLORS,
  SCRIPT_ELEMENT_TYPES,
  SCRIPT_FORMATS,
  type RevisionColor,
} from "@shared/domain/enums";
import type {
  ClientScene,
  ClientScriptElement,
  ScreenplayDiffResult,
  ScreenplaySettingsResolved,
  ScreenplayVersionSummary,
} from "@shared/domain/screenplay";

export const CreateScreenplayInputSchema = z.object({
  projectId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200),
  formatStandard: z.enum(SCRIPT_FORMATS).optional(),
  episodeId: z.string().trim().min(1).nullable().optional(),
});
export type CreateScreenplayInput = z.input<typeof CreateScreenplayInputSchema>;

export const GetScreenplayInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
});
export type GetScreenplayInput = z.input<typeof GetScreenplayInputSchema>;

export const ScriptElementInputSchema = z.object({
  id: z.string().trim().min(1).max(100),
  type: z.enum(SCRIPT_ELEMENT_TYPES),
  content: z.string().max(50000),
  sceneId: z.string().nullable().optional(),
  formattingAttrs: z.record(z.unknown()).optional(),
  dualDialogueGroupId: z.string().trim().min(1).max(100).nullable().optional(),
  dualDialogueSide: z.enum(DUAL_DIALOGUE_SIDES).nullable().optional(),
  revisionColor: z.enum(REVISION_COLORS).optional(),
  revisionMarked: z.boolean().optional(),
});
export type ScriptElementInput = z.input<typeof ScriptElementInputSchema>;

export const SaveScreenplayContentInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  elements: z.array(ScriptElementInputSchema).max(20000),
  expectedUpdatedAt: z.string().optional(),
  forceOverwrite: z.boolean().optional().default(false),
});
export type SaveScreenplayContentInput = z.input<
  typeof SaveScreenplayContentInputSchema
>;

export const UpdateSceneMetaInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  sceneId: z.string().trim().min(1),
  sceneNumber: z.string().trim().max(32).optional(),
  heading: z.string().trim().max(300).optional(),
  intExt: z.string().trim().max(40).optional(),
  location: z.string().trim().max(200).optional(),
  timeOfDay: z.string().trim().max(80).optional(),
  synopsis: z.string().max(10000).optional(),
  notes: z.string().max(10000).optional(),
  actLabel: z.string().trim().max(80).optional(),
});
export type UpdateSceneMetaInput = z.input<typeof UpdateSceneMetaInputSchema>;

export const ReorderScenesInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  orderedSceneIds: z.array(z.string().trim().min(1)).min(1),
});
export type ReorderScenesInput = z.input<typeof ReorderScenesInputSchema>;

export const ListScreenplayVersionsInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  includeSnapshot: z.boolean().optional().default(false),
});
export type ListScreenplayVersionsInput = z.input<
  typeof ListScreenplayVersionsInputSchema
>;

export const CreateScreenplayVersionInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  label: z.string().trim().min(1).max(120),
  revisionColor: z.enum(REVISION_COLORS).optional().default("white"),
  notes: z.string().trim().max(2000).optional().default(""),
  markAsCurrent: z.boolean().optional().default(true),
});
export type CreateScreenplayVersionInput = z.input<
  typeof CreateScreenplayVersionInputSchema
>;

export const RestoreScreenplayVersionInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  versionId: z.string().trim().min(1),
});
export type RestoreScreenplayVersionInput = z.input<
  typeof RestoreScreenplayVersionInputSchema
>;

export const CompareScreenplayVersionsInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  baseVersionId: z.string().trim().min(1),
  targetVersionId: z.string().trim().min(1),
});
export type CompareScreenplayVersionsInput = z.input<
  typeof CompareScreenplayVersionsInputSchema
>;

export const WriteScreenplayRecoveryInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200),
  baseUpdatedAt: z.string(),
  elements: z.array(ScriptElementInputSchema).max(20000),
});
export type WriteScreenplayRecoveryInput = z.input<
  typeof WriteScreenplayRecoveryInputSchema
>;

export const ClearScreenplayRecoveryInputSchema = z.object({
  screenplayId: z.string().trim().min(1),
});
export type ClearScreenplayRecoveryInput = z.input<
  typeof ClearScreenplayRecoveryInputSchema
>;

export interface ScreenplayRecoveryDto {
  screenplayId: string;
  title: string;
  baseUpdatedAt: string;
  savedAt: string;
  elements: ClientScriptElement[];
}

export interface ScreenplayVersionDetailDto extends ScreenplayVersionSummary {
  screenplayId: string;
  snapshot?: ClientScriptElement[];
}

export interface ScreenplayWorkspaceDto {
  screenplay: {
    id: string;
    projectId: string;
    episodeId: string | null;
    title: string;
    formatStandard: string;
    currentVersionId: string | null;
    pageCount: number;
    wordCount: number;
    sceneCount: number;
    estimatedRuntimeMin: number;
    updatedAt: string;
    createdAt: string;
  };
  project: {
    id: string;
    title: string;
    projectType: string;
    writingLanguage: string;
    scriptFormat: string;
  };
  settings: ScreenplaySettingsResolved;
  scenes: ClientScene[];
  elements: ClientScriptElement[];
  versions: Array<
    Omit<ScreenplayVersionSummary, "revisionColor"> & {
      revisionColor: RevisionColor;
    }
  >;
  projectCharacters: Array<{ id: string; name: string }>;
  recoverySnapshot: ScreenplayRecoveryDto | null;
}

export type SaveScreenplayContentResultDto =
  | {
      conflict: false;
      workspace: ScreenplayWorkspaceDto;
      idRemap?: Record<string, string>;
    }
  | {
      conflict: true;
      serverUpdatedAt: string;
      serverElementCount: number;
      serverWordCount: number;
    };

export interface CompareScreenplayResultDto {
  baseLabel: string;
  targetLabel: string;
  diff: ScreenplayDiffResult;
}
