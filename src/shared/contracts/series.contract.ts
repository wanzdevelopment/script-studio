import { z } from "zod";
import { PROJECT_STATUSES } from "@shared/domain/enums";
import type { StoryArcDto } from "@shared/contracts/story.contract";

export const CreateSeasonInputSchema = z.object({
  projectId: z.string().trim().min(1),
  seasonNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  logline: z.string().max(2000).optional().default(""),
  synopsis: z.string().max(20000).optional().default(""),
  seasonArc: z.string().max(5000).optional().default(""),
  notes: z.string().max(20000).optional().default(""),
});
export type CreateSeasonInput = z.input<typeof CreateSeasonInputSchema>;

export const UpdateSeasonInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  seasonNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  logline: z.string().max(2000).optional(),
  synopsis: z.string().max(20000).optional(),
  seasonArc: z.string().max(5000).optional(),
  notes: z.string().max(20000).optional(),
});
export type UpdateSeasonInput = z.input<typeof UpdateSeasonInputSchema>;

export const CreateEpisodeInputSchema = z.object({
  projectId: z.string().trim().min(1),
  seasonId: z.string().trim().min(1),
  episodeNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  logline: z.string().max(2000).optional().default(""),
  synopsis: z.string().max(20000).optional().default(""),
  mainConflict: z.string().max(5000).optional().default(""),
  characterFocus: z.array(z.string()).optional().default([]),
  storyArc: z.string().trim().max(200).optional().default(""),
  status: z.enum(PROJECT_STATUSES).optional().default("idea"),
  notes: z.string().max(20000).optional().default(""),
});
export type CreateEpisodeInput = z.input<typeof CreateEpisodeInputSchema>;

export const UpdateEpisodeInputSchema = z.object({
  projectId: z.string().trim().min(1),
  id: z.string().trim().min(1),
  seasonId: z.string().trim().optional(),
  episodeNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  logline: z.string().max(2000).optional(),
  synopsis: z.string().max(20000).optional(),
  mainConflict: z.string().max(5000).optional(),
  characterFocus: z.array(z.string()).optional(),
  storyArc: z.string().trim().max(200).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  notes: z.string().max(20000).optional(),
});
export type UpdateEpisodeInput = z.input<typeof UpdateEpisodeInputSchema>;

export const ReorderEpisodesInputSchema = z.object({
  projectId: z.string().trim().min(1),
  seasonId: z.string().trim().min(1),
  orderedEpisodeIds: z.array(z.string().trim().min(1)).min(1),
  renumber: z.boolean().optional().default(true),
});
export type ReorderEpisodesInput = z.input<typeof ReorderEpisodesInputSchema>;

export interface EpisodeSummaryDto {
  id: string;
  projectId: string;
  seasonId: string;
  episodeNumber: number;
  title: string;
  logline: string;
  synopsis: string;
  mainConflict: string;
  characterFocus: string[];
  storyArc: string;
  status: string;
  notes: string;
  sortOrder: number;
  primaryScreenplay: {
    id: string;
    title: string;
    pageCount: number;
    sceneCount: number;
    wordCount: number;
  } | null;
  updatedAt: string;
}

export interface SeasonDetailDto {
  id: string;
  projectId: string;
  seasonNumber: number;
  title: string;
  logline: string;
  synopsis: string;
  seasonArc: string;
  notes: string;
  sortOrder: number;
  episodes: EpisodeSummaryDto[];
  updatedAt: string;
}

export interface SeriesHubDto {
  project: {
    id: string;
    title: string;
    projectType: string;
  };
  seasons: SeasonDetailDto[];
  storyArcs: StoryArcDto[];
}
