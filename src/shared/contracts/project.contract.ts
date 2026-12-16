import { z } from "zod";
import {
  FONT_FAMILIES,
  HEADING_STYLE_RULES,
  MarginsSchema,
  PAPER_SIZES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  SCENE_NUMBERING_RULES,
  SCRIPT_FORMATS,
  STRUCTURE_TYPES,
  VietnameseFormatConfigSchema,
  type FontFamily,
  type HeadingStyleRule,
  type PageMargins,
  type PaperSize,
  type ProjectStatus,
  type ProjectType,
  type SceneNumberingRule,
  type ScriptFormat,
  type StructureType,
  type VietnameseFormatConfig,
} from "@shared/domain/enums";

export const ListProjectsInputSchema = z
  .object({
    q: z.string().trim().max(200).optional(),
    projectType: z.string().trim().optional(),
    status: z.string().trim().optional(),
    sort: z
      .enum(["updated_desc", "created_desc", "title_asc"])
      .optional()
      .default("updated_desc"),
    archived: z.boolean().optional().default(false),
  })
  .optional();

export type ListProjectsInput = z.input<typeof ListProjectsInputSchema>;

export const CreateProjectInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  projectType: z.enum(PROJECT_TYPES).default("feature_film"),
  genre: z.string().trim().max(120).optional().default(""),
  writingLanguage: z.string().trim().max(40).optional(),
  targetMarket: z.string().trim().max(120).optional().default(""),
  scriptFormat: z.enum(SCRIPT_FORMATS).optional(),
  shortDescription: z.string().trim().max(2000).optional().default(""),
  logline: z.string().trim().max(1000).optional().default(""),
  status: z.enum(PROJECT_STATUSES).optional().default("idea"),
});

export type CreateProjectInput = z.input<typeof CreateProjectInputSchema>;

export const ProjectIdInputSchema = z.object({
  id: z.string().trim().min(1),
});

export const ArchiveProjectInputSchema = z.object({
  id: z.string().trim().min(1),
  archived: z.boolean().default(true),
});

export const DeleteProjectInputSchema = z.object({
  id: z.string().trim().min(1),
  permanent: z.boolean().optional().default(false),
});

export const UpdateProjectInputSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  projectType: z.enum(PROJECT_TYPES).optional(),
  genre: z.string().trim().max(120).optional(),
  writingLanguage: z.string().trim().max(40).optional(),
  targetMarket: z.string().trim().max(120).optional(),
  scriptFormat: z.enum(SCRIPT_FORMATS).optional(),
  shortDescription: z.string().trim().max(2000).optional(),
  logline: z.string().trim().max(1000).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  structureType: z.enum(STRUCTURE_TYPES).optional(),
  customStructureJson: z.string().max(10000).optional(),
  coverImageAttachmentId: z.string().nullable().optional(),
  settings: z
    .object({
      paperSize: z.enum(PAPER_SIZES).optional(),
      fontFamily: z.enum(FONT_FAMILIES).optional(),
      fontSizePt: z.number().int().min(8).max(24).optional(),
      lineHeight: z.number().min(0.8).max(2.5).optional(),
      margins: MarginsSchema.optional(),
      sceneNumberingRule: z.enum(SCENE_NUMBERING_RULES).optional(),
      headingStyleRule: z.enum(HEADING_STYLE_RULES).optional(),
      minutesPerPageEstimate: z.number().min(0.2).max(5).optional(),
      vietnameseFormatConfig: VietnameseFormatConfigSchema.optional(),
    })
    .optional(),
});

export type UpdateProjectInput = z.input<typeof UpdateProjectInputSchema>;

export interface ProjectCountsDto {
  documents: number;
  screenplays: number;
  seasons: number;
}

export interface ProjectListItemDto {
  id: string;
  workspaceId: string;
  title: string;
  projectType: ProjectType | string;
  genre: string;
  writingLanguage: string;
  targetMarket: string;
  scriptFormat: ScriptFormat | string;
  shortDescription: string;
  logline: string;
  status: ProjectStatus | string;
  coverImageAttachmentId: string | null;
  coverAssetUrl: string | null;
  structureType: StructureType | string;
  isArchived: boolean;
  archivedAt: string | null;
  deletedAt: string | null;
  lastOpenedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count: ProjectCountsDto;
}

export interface ProjectSettingsDto {
  id: string;
  projectId: string;
  paperSize: PaperSize | string;
  fontFamily: FontFamily | string;
  fontSizePt: number;
  lineHeight: number;
  margins: PageMargins;
  sceneNumberingRule: SceneNumberingRule | string;
  headingStyleRule: HeadingStyleRule | string;
  vietnameseFormatConfig: VietnameseFormatConfig;
  minutesPerPageEstimate: number;
}

export interface ProjectScreenplaySummaryDto {
  id: string;
  title: string;
  formatStandard: string;
  pageCount: number;
  wordCount: number;
  sceneCount: number;
  estimatedRuntimeMin: number;
  updatedAt: string;
}

export interface ProjectSeasonSummaryDto {
  id: string;
  seasonNumber: number;
  title: string;
  episodes: Array<{
    id: string;
    episodeNumber: number;
    title: string;
    status: string;
  }>;
}

export interface ProjectDocumentSummaryDto {
  id: string;
  title: string;
  docType: string;
  currentRevision: number;
  updatedAt: string;
}

export interface ProjectDetailDto {
  id: string;
  workspaceId: string;
  title: string;
  projectType: ProjectType | string;
  genre: string;
  writingLanguage: string;
  targetMarket: string;
  scriptFormat: ScriptFormat | string;
  shortDescription: string;
  logline: string;
  status: ProjectStatus | string;
  coverImageAttachmentId: string | null;
  coverAssetUrl: string | null;
  structureType: StructureType | string;
  customStructureJson: string;
  isArchived: boolean;
  archivedAt: string | null;
  deletedAt: string | null;
  lastOpenedAt: string | null;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettingsDto | null;
  screenplays: ProjectScreenplaySummaryDto[];
  seasons: ProjectSeasonSummaryDto[];
  documents: ProjectDocumentSummaryDto[];
}

export interface DashboardSummaryDto {
  totalActiveProjects: number;
  totalActiveDocuments: number;
  totalScreenplays: number;
  totalScenes: number;
  recentProjects: ProjectListItemDto[];
  newestProjects: ProjectListItemDto[];
  recentDocuments: Array<{
    id: string;
    title: string;
    docType: string;
    projectId: string | null;
    projectTitle: string | null;
    updatedAt: string;
  }>;
}
