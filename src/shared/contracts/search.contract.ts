import { z } from "zod";

export const GLOBAL_SEARCH_ENTITY_TYPES = [
  "project",
  "screenplay",
  "scene",
  "character",
  "dialogue",
  "story_bible",
  "note",
  "document",
  "episode",
  "timeline",
] as const;

export type GlobalSearchEntityType =
  (typeof GLOBAL_SEARCH_ENTITY_TYPES)[number];

export const GlobalSearchInputSchema = z.object({
  q: z.string().trim().max(200).optional().default(""),
  types: z.array(z.enum(GLOBAL_SEARCH_ENTITY_TYPES)).optional().default([]),
  projectId: z.string().trim().optional(),
  tag: z.string().trim().max(100).optional().default(""),
  character: z.string().trim().max(120).optional().default(""),
  location: z.string().trim().max(120).optional().default(""),
  dateFrom: z.string().trim().max(40).optional().default(""),
  dateTo: z.string().trim().max(40).optional().default(""),
});

export type GlobalSearchInput = z.input<typeof GlobalSearchInputSchema>;

export interface GlobalSearchResultDto {
  id: string;
  entityType: GlobalSearchEntityType;
  title: string;
  snippet: string;
  projectId: string | null;
  projectTitle: string | null;
  updatedAt: string;
  href: string;
}

export interface GlobalSearchResponseDto {
  results: GlobalSearchResultDto[];
  total: number;
}
