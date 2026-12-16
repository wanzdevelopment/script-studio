import { createId } from "@paralleldrive/cuid2";
import { and, asc, eq, isNull } from "drizzle-orm";
import type {
  CreateEpisodeInput,
  CreateSeasonInput,
  EpisodeSummaryDto,
  ReorderEpisodesInput,
  SeasonDetailDto,
  SeriesHubDto,
  UpdateEpisodeInput,
  UpdateSeasonInput,
} from "@shared/contracts/series.contract";
import { safeJsonParse } from "@shared/domain/enums";
import {
  episodes,
  projects,
  scenes,
  screenplays,
  screenplayVersions,
  scriptElements,
  seasons,
  storyArcs,
} from "@main/database/schema";
import { runInTransaction } from "@main/database/transaction";
import type { ActiveVaultContext } from "@main/services/vault.service";

function assertOwnedProject(ctx: ActiveVaultContext, projectId: string) {
  const proj = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.deletedAt)
      )
    )
    .get();
  if (!proj) throw new Error("Project not found");
  return proj;
}

function mapEpisodeDto(
  ep: typeof episodes.$inferSelect,
  spByEpisode: Map<string, typeof screenplays.$inferSelect>
): EpisodeSummaryDto {
  const sp = spByEpisode.get(ep.id);
  return {
    id: ep.id,
    projectId: ep.projectId,
    seasonId: ep.seasonId,
    episodeNumber: ep.episodeNumber,
    title: ep.title,
    logline: ep.logline,
    synopsis: ep.synopsis,
    mainConflict: ep.mainConflict,
    characterFocus: safeJsonParse<string[]>(ep.characterFocusJson, []),
    storyArc: ep.storyArc,
    status: ep.status,
    notes: ep.notes,
    sortOrder: ep.sortOrder,
    primaryScreenplay: sp
      ? {
          id: sp.id,
          title: sp.title,
          pageCount: sp.pageCount,
          sceneCount: sp.sceneCount,
          wordCount: sp.wordCount,
        }
      : null,
    updatedAt: ep.updatedAt,
  };
}

export function getSeriesHub(
  ctx: ActiveVaultContext,
  projectId: string
): SeriesHubDto {
  const proj = assertOwnedProject(ctx, projectId);

  const seasonRows = ctx.db
    .select()
    .from(seasons)
    .where(and(eq(seasons.projectId, proj.id), isNull(seasons.deletedAt)))
    .orderBy(asc(seasons.sortOrder), asc(seasons.seasonNumber))
    .all();

  const episodeRows = ctx.db
    .select()
    .from(episodes)
    .where(and(eq(episodes.projectId, proj.id), isNull(episodes.deletedAt)))
    .orderBy(asc(episodes.sortOrder), asc(episodes.episodeNumber))
    .all();

  const spRows = ctx.db
    .select()
    .from(screenplays)
    .where(and(eq(screenplays.projectId, proj.id), isNull(screenplays.deletedAt)))
    .all();

  const spByEpisode = new Map<string, typeof screenplays.$inferSelect>();
  for (const sp of spRows) {
    if (sp.episodeId && !spByEpisode.has(sp.episodeId)) {
      spByEpisode.set(sp.episodeId, sp);
    }
  }

  const arcRows = ctx.db
    .select()
    .from(storyArcs)
    .where(and(eq(storyArcs.projectId, proj.id), isNull(storyArcs.deletedAt)))
    .orderBy(asc(storyArcs.sortOrder))
    .all();

  return {
    project: {
      id: proj.id,
      title: proj.title,
      projectType: proj.projectType,
    },
    seasons: seasonRows.map((s) => ({
      id: s.id,
      projectId: s.projectId,
      seasonNumber: s.seasonNumber,
      title: s.title,
      logline: s.logline,
      synopsis: s.synopsis,
      seasonArc: s.seasonArc,
      notes: s.notes,
      sortOrder: s.sortOrder,
      episodes: episodeRows
        .filter((ep) => ep.seasonId === s.id)
        .map((ep) => mapEpisodeDto(ep, spByEpisode)),
      updatedAt: s.updatedAt,
    })),
    storyArcs: arcRows.map((a) => ({
      id: a.id,
      projectId: a.projectId,
      seasonId: a.seasonId,
      characterId: a.characterId,
      title: a.title,
      arcType: a.arcType,
      summary: a.summary,
      startingState: a.startingState,
      turningPoint: a.turningPoint,
      endingState: a.endingState,
      status: a.status,
      sortOrder: a.sortOrder,
      updatedAt: a.updatedAt,
    })),
  };
}

export function createSeason(
  ctx: ActiveVaultContext,
  input: CreateSeasonInput
): SeasonDetailDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(seasons)
    .where(and(eq(seasons.projectId, input.projectId), isNull(seasons.deletedAt)))
    .all();

  const now = new Date().toISOString();
  const id = createId();
  const seasonNumber = input.seasonNumber ?? existing.length + 1;

  ctx.db
    .insert(seasons)
    .values({
      id,
      projectId: input.projectId,
      seasonNumber,
      title: input.title,
      logline: input.logline ?? "",
      synopsis: input.synopsis ?? "",
      seasonArc: input.seasonArc ?? "",
      notes: input.notes ?? "",
      sortOrder: existing.length,
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();

  const created = ctx.db.select().from(seasons).where(eq(seasons.id, id)).get()!;
  return {
    id: created.id,
    projectId: created.projectId,
    seasonNumber: created.seasonNumber,
    title: created.title,
    logline: created.logline,
    synopsis: created.synopsis,
    seasonArc: created.seasonArc,
    notes: created.notes,
    sortOrder: created.sortOrder,
    episodes: [],
    updatedAt: created.updatedAt,
  };
}

export function updateSeason(
  ctx: ActiveVaultContext,
  input: UpdateSeasonInput
): SeasonDetailDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(seasons)
    .where(
      and(
        eq(seasons.id, input.id),
        eq(seasons.projectId, input.projectId),
        isNull(seasons.deletedAt)
      )
    )
    .get();
  if (!existing) throw new Error("Season not found");

  const now = new Date().toISOString();
  ctx.db
    .update(seasons)
    .set({
      ...(input.seasonNumber !== undefined
        ? { seasonNumber: input.seasonNumber }
        : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.logline !== undefined ? { logline: input.logline } : {}),
      ...(input.synopsis !== undefined ? { synopsis: input.synopsis } : {}),
      ...(input.seasonArc !== undefined ? { seasonArc: input.seasonArc } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(seasons.id, existing.id))
    .run();

  const hub = getSeriesHub(ctx, input.projectId);
  return hub.seasons.find((s) => s.id === existing.id)!;
}

export function deleteSeason(
  ctx: ActiveVaultContext,
  projectId: string,
  seasonId: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const existing = ctx.db
    .select()
    .from(seasons)
    .where(and(eq(seasons.id, seasonId), eq(seasons.projectId, projectId)))
    .get();
  if (!existing) throw new Error("Season not found");

  const now = new Date().toISOString();
  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .update(seasons)
      .set({
        deletedAt: now,
        updatedAt: now,
        revisionClock: existing.revisionClock + 1,
      })
      .where(eq(seasons.id, existing.id))
      .run();

    ctx.db
      .update(episodes)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(episodes.seasonId, existing.id))
      .run();
  });

  return { deleted: true };
}

export function createEpisode(
  ctx: ActiveVaultContext,
  input: CreateEpisodeInput
): EpisodeSummaryDto {
  const proj = assertOwnedProject(ctx, input.projectId);
  const season = ctx.db
    .select()
    .from(seasons)
    .where(
      and(
        eq(seasons.id, input.seasonId),
        eq(seasons.projectId, proj.id),
        isNull(seasons.deletedAt)
      )
    )
    .get();
  if (!season) throw new Error("Season not found");

  const existingEps = ctx.db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(eq(episodes.seasonId, season.id), isNull(episodes.deletedAt)))
    .all();

  const epNum = input.episodeNumber ?? existingEps.length + 1;
  const now = new Date().toISOString();
  const episodeId = createId();
  const screenplayId = createId();
  const sceneId = createId();
  const el1Id = createId();
  const el2Id = createId();
  const versionId = createId();

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .insert(episodes)
      .values({
        id: episodeId,
        projectId: proj.id,
        seasonId: season.id,
        episodeNumber: epNum,
        title: input.title,
        logline: input.logline ?? "",
        synopsis: input.synopsis ?? "",
        mainConflict: input.mainConflict ?? "",
        characterFocusJson: JSON.stringify(input.characterFocus ?? []),
        storyArc: input.storyArc ?? "",
        status: input.status ?? "idea",
        notes: input.notes ?? "",
        sortOrder: existingEps.length,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    ctx.db
      .insert(screenplays)
      .values({
        id: screenplayId,
        projectId: proj.id,
        episodeId,
        title: `${epNum}. ${input.title}`,
        formatStandard: proj.scriptFormat,
        currentVersionId: versionId,
        pageCount: 1,
        wordCount: 0,
        sceneCount: 1,
        estimatedRuntimeMin: 1,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    ctx.db
      .insert(scenes)
      .values({
        id: sceneId,
        screenplayId,
        sceneNumber: "1",
        heading: "",
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    ctx.db
      .insert(scriptElements)
      .values([
        {
          id: el1Id,
          screenplayId,
          sceneId,
          type: "scene_heading",
          content: "",
          sortOrder: 0,
          formattingAttrsJson: "{}",
          revisionColor: "white",
          revisionMarked: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: el2Id,
          screenplayId,
          sceneId,
          type: "action",
          content: "",
          sortOrder: 1,
          formattingAttrsJson: "{}",
          revisionColor: "white",
          revisionMarked: false,
          createdAt: now,
          updatedAt: now,
        },
      ])
      .run();

    ctx.db
      .insert(screenplayVersions)
      .values({
        id: versionId,
        screenplayId,
        versionNumber: 1,
        label: "Draft 1",
        revisionColor: "white",
        isCurrent: true,
        snapshotJson: JSON.stringify([
          { id: el1Id, type: "scene_heading", content: "", sceneId },
          { id: el2Id, type: "action", content: "", sceneId },
        ]),
        createdAt: now,
      })
      .run();
  });

  const epRow = ctx.db
    .select()
    .from(episodes)
    .where(eq(episodes.id, episodeId))
    .get()!;
  const spRow = ctx.db
    .select()
    .from(screenplays)
    .where(eq(screenplays.id, screenplayId))
    .get()!;

  return mapEpisodeDto(epRow, new Map([[episodeId, spRow]]));
}

export function updateEpisode(
  ctx: ActiveVaultContext,
  input: UpdateEpisodeInput
): EpisodeSummaryDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(episodes)
    .where(
      and(
        eq(episodes.id, input.id),
        eq(episodes.projectId, input.projectId),
        isNull(episodes.deletedAt)
      )
    )
    .get();
  if (!existing) throw new Error("Episode not found");

  const now = new Date().toISOString();
  ctx.db
    .update(episodes)
    .set({
      ...(input.seasonId !== undefined ? { seasonId: input.seasonId } : {}),
      ...(input.episodeNumber !== undefined
        ? { episodeNumber: input.episodeNumber }
        : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.logline !== undefined ? { logline: input.logline } : {}),
      ...(input.synopsis !== undefined ? { synopsis: input.synopsis } : {}),
      ...(input.mainConflict !== undefined
        ? { mainConflict: input.mainConflict }
        : {}),
      ...(input.characterFocus !== undefined
        ? { characterFocusJson: JSON.stringify(input.characterFocus) }
        : {}),
      ...(input.storyArc !== undefined ? { storyArc: input.storyArc } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(episodes.id, existing.id))
    .run();

  const hub = getSeriesHub(ctx, input.projectId);
  for (const s of hub.seasons) {
    const found = s.episodes.find((e) => e.id === existing.id);
    if (found) return found;
  }
  throw new Error("Episode not found after update");
}

export function deleteEpisode(
  ctx: ActiveVaultContext,
  projectId: string,
  episodeId: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const existing = ctx.db
    .select()
    .from(episodes)
    .where(and(eq(episodes.id, episodeId), eq(episodes.projectId, projectId)))
    .get();
  if (!existing) throw new Error("Episode not found");

  const now = new Date().toISOString();
  ctx.db
    .update(episodes)
    .set({
      deletedAt: now,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(episodes.id, existing.id))
    .run();
  return { deleted: true };
}

export function reorderEpisodes(
  ctx: ActiveVaultContext,
  input: ReorderEpisodesInput
): EpisodeSummaryDto[] {
  assertOwnedProject(ctx, input.projectId);
  const renumber = input.renumber ?? true;
  const now = new Date().toISOString();

  runInTransaction(ctx.sqlite, () => {
    input.orderedEpisodeIds.forEach((epId, index) => {
      ctx.db
        .update(episodes)
        .set({
          sortOrder: index,
          ...(renumber ? { episodeNumber: index + 1 } : {}),
          updatedAt: now,
        })
        .where(
          and(
            eq(episodes.id, epId),
            eq(episodes.projectId, input.projectId),
            eq(episodes.seasonId, input.seasonId)
          )
        )
        .run();
    });
  });

  const hub = getSeriesHub(ctx, input.projectId);
  const season = hub.seasons.find((s) => s.id === input.seasonId);
  return season?.episodes ?? [];
}
