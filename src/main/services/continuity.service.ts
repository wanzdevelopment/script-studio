import { createId } from "@paralleldrive/cuid2";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type {
  ContinuityEntryDto,
  ContinuityHubDto,
  ContinuityMatrixRowDto,
  ContinuityWarningDto,
  CreateContinuityEntryInput,
  ListContinuityInput,
  UpdateContinuityEntryInput,
} from "@shared/contracts/character-continuity.contract";
import { normalizeCharacterCueName } from "@shared/domain/screenplay";
import {
  CONTINUITY_CATEGORIES,
  CONTINUITY_SEVERITIES,
  CONTINUITY_STATUSES,
  type ContinuityCategory,
  type ContinuitySeverity,
  type ContinuityStatus,
} from "@shared/domain/story-templates";
import {
  characters,
  continuityEntries,
  episodes,
  projects,
  scenes,
  screenplays,
  scriptElements,
  seasons,
  timelineEvents,
} from "@main/database/schema";
import {
  computeCharacterAppearancesMap,
  listProjectCharacterRows,
} from "@main/services/character.service";
import type { ActiveVaultContext } from "@main/services/vault.service";

function normalizeNameKey(raw: string): string {
  return raw.normalize("NFC").trim().toLocaleLowerCase("vi");
}

function normalizeCategory(raw: string): ContinuityCategory {
  if ((CONTINUITY_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as ContinuityCategory;
  }
  return "other";
}

function normalizeStatus(raw: string): ContinuityStatus {
  if ((CONTINUITY_STATUSES as readonly string[]).includes(raw)) {
    return raw as ContinuityStatus;
  }
  return "open";
}

function normalizeSeverity(raw: string): ContinuitySeverity {
  if ((CONTINUITY_SEVERITIES as readonly string[]).includes(raw)) {
    return raw as ContinuitySeverity;
  }
  return "medium";
}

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

export function getContinuityHub(
  ctx: ActiveVaultContext,
  input: ListContinuityInput
): ContinuityHubDto {
  assertOwnedProject(ctx, input.projectId);

  const seasonRows = ctx.db
    .select()
    .from(seasons)
    .where(and(eq(seasons.projectId, input.projectId), isNull(seasons.deletedAt)))
    .orderBy(asc(seasons.seasonNumber), asc(seasons.sortOrder))
    .all();

  const episodeRows = ctx.db
    .select()
    .from(episodes)
    .where(and(eq(episodes.projectId, input.projectId), isNull(episodes.deletedAt)))
    .orderBy(asc(episodes.sortOrder), asc(episodes.episodeNumber))
    .all();

  const spRows = ctx.db
    .select()
    .from(screenplays)
    .where(
      and(
        eq(screenplays.projectId, input.projectId),
        isNull(screenplays.deletedAt)
      )
    )
    .all();

  const spIds = spRows.map((s) => s.id);
  const sceneRows =
    spIds.length > 0
      ? ctx.db
          .select()
          .from(scenes)
          .where(and(inArray(scenes.screenplayId, spIds), isNull(scenes.deletedAt)))
          .orderBy(asc(scenes.sortOrder))
          .all()
      : [];

  const charRows = listProjectCharacterRows(ctx, input.projectId);
  const seasonById = new Map(seasonRows.map((s) => [s.id, s]));
  const episodeById = new Map(episodeRows.map((e) => [e.id, e]));
  const sceneById = new Map(sceneRows.map((sc) => [sc.id, sc]));
  const charById = new Map(charRows.map((c) => [c.id, c]));

  const allEntries = ctx.db
    .select()
    .from(continuityEntries)
    .where(
      and(
        eq(continuityEntries.projectId, input.projectId),
        isNull(continuityEntries.deletedAt)
      )
    )
    .orderBy(desc(continuityEntries.updatedAt))
    .all();

  const summary = {
    total: allEntries.length,
    open: 0,
    inReview: 0,
    resolved: 0,
    highOrCriticalOpen: 0,
  };
  for (const e of allEntries) {
    const st = normalizeStatus(e.status);
    const sev = normalizeSeverity(e.severity);
    if (st === "open") {
      summary.open += 1;
      if (sev === "high" || sev === "critical") summary.highOrCriticalOpen += 1;
    } else if (st === "in_review") {
      summary.inReview += 1;
    } else if (st === "resolved") {
      summary.resolved += 1;
    }
  }

  const filtered = allEntries.filter((e) => {
    if (input.status && normalizeStatus(e.status) !== input.status) return false;
    if (input.category && normalizeCategory(e.category) !== input.category)
      return false;
    if (input.severity && normalizeSeverity(e.severity) !== input.severity)
      return false;
    if (input.characterId && e.characterId !== input.characterId) return false;
    if (input.episodeId && e.episodeId !== input.episodeId) return false;
    return true;
  });

  const entryDtos: ContinuityEntryDto[] = filtered.map((e) => {
    const sc = e.sceneId ? sceneById.get(e.sceneId) : undefined;
    const ep = e.episodeId ? episodeById.get(e.episodeId) : undefined;
    const se = e.seasonId
      ? seasonById.get(e.seasonId)
      : ep
        ? seasonById.get(ep.seasonId)
        : undefined;
    const ch = e.characterId ? charById.get(e.characterId) : undefined;
    return {
      id: e.id,
      projectId: e.projectId,
      seasonId: e.seasonId,
      episodeId: e.episodeId,
      sceneId: e.sceneId,
      characterId: e.characterId,
      category: normalizeCategory(e.category),
      title: e.title,
      details: e.details,
      status: normalizeStatus(e.status),
      severity: normalizeSeverity(e.severity),
      resolvedAt: e.resolvedAt,
      seasonNumber: se?.seasonNumber ?? null,
      episodeNumber: ep?.episodeNumber ?? null,
      episodeTitle: ep?.title ?? null,
      sceneNumber: sc?.sceneNumber ?? null,
      sceneHeading: sc?.heading ?? null,
      characterName: ch?.name ?? null,
      updatedAt: e.updatedAt,
    };
  });

  // Build Character x Episode (or Scene) Matrix
  const appearancesMap = computeCharacterAppearancesMap(
    ctx,
    input.projectId,
    charRows
  );
  const spById = new Map(spRows.map((s) => [s.id, s]));

  const useEpisodeCols = episodeRows.length > 0;
  const matrixColumns: ContinuityHubDto["matrixColumns"] = useEpisodeCols
    ? episodeRows.map((ep) => {
        const se = seasonById.get(ep.seasonId);
        return {
          refId: ep.id,
          label: `S${se?.seasonNumber ?? 1}E${ep.episodeNumber}`,
          kind: "episode",
        };
      })
    : sceneRows.slice(0, 40).map((sc) => ({
        refId: sc.id,
        label: `#${sc.sceneNumber || "?"}`,
        kind: "scene",
      }));

  const openEntries = allEntries.filter(
    (e) => normalizeStatus(e.status) !== "resolved"
  );

  const matrixRows: ContinuityMatrixRowDto[] = charRows.map((ch) => {
    const apps = appearancesMap.get(ch.id) ?? [];
    const cells = matrixColumns.map((col) => {
      if (col.kind === "episode") {
        const sceneCount = apps.filter((a) => a.episodeId === col.refId).length;
        const openIssueCount = openEntries.filter((e) => {
          if (e.characterId !== ch.id) return false;
          if (e.episodeId === col.refId) return true;
          if (e.sceneId) {
            const sc = sceneById.get(e.sceneId);
            const sp = sc ? spById.get(sc.screenplayId) : undefined;
            return sp?.episodeId === col.refId;
          }
          return false;
        }).length;
        return { refId: col.refId, sceneCount, openIssueCount };
      }
      const sceneCount = apps.some((a) => a.sceneId === col.refId) ? 1 : 0;
      const openIssueCount = openEntries.filter(
        (e) => e.characterId === ch.id && e.sceneId === col.refId
      ).length;
      return { refId: col.refId, sceneCount, openIssueCount };
    });

    return {
      characterId: ch.id,
      characterName: ch.name,
      role: ch.role,
      cells,
    };
  });

  return {
    projectId: input.projectId,
    entries: entryDtos,
    summary,
    matrixColumns,
    matrixRows,
    lookups: {
      seasons: seasonRows.map((s) => ({
        id: s.id,
        seasonNumber: s.seasonNumber,
        title: s.title,
      })),
      episodes: episodeRows.map((ep) => ({
        id: ep.id,
        seasonId: ep.seasonId,
        episodeNumber: ep.episodeNumber,
        title: ep.title,
      })),
      scenes: sceneRows.map((sc) => ({
        id: sc.id,
        screenplayId: sc.screenplayId,
        sceneNumber: sc.sceneNumber,
        heading: sc.heading,
      })),
      characters: charRows.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
      })),
    },
  };
}

function resolveSingleContinuityEntryDto(
  ctx: ActiveVaultContext,
  entryId: string
): ContinuityEntryDto {
  const row = ctx.db
    .select()
    .from(continuityEntries)
    .where(eq(continuityEntries.id, entryId))
    .get()!;

  const sc = row.sceneId
    ? ctx.db.select().from(scenes).where(eq(scenes.id, row.sceneId)).get()
    : undefined;
  const ep = row.episodeId
    ? ctx.db.select().from(episodes).where(eq(episodes.id, row.episodeId)).get()
    : undefined;
  const seId = row.seasonId ?? ep?.seasonId ?? null;
  const se = seId
    ? ctx.db.select().from(seasons).where(eq(seasons.id, seId)).get()
    : undefined;
  const ch = row.characterId
    ? ctx.db
        .select()
        .from(characters)
        .where(eq(characters.id, row.characterId))
        .get()
    : undefined;

  return {
    id: row.id,
    projectId: row.projectId,
    seasonId: row.seasonId,
    episodeId: row.episodeId,
    sceneId: row.sceneId,
    characterId: row.characterId,
    category: normalizeCategory(row.category),
    title: row.title,
    details: row.details,
    status: normalizeStatus(row.status),
    severity: normalizeSeverity(row.severity),
    resolvedAt: row.resolvedAt,
    seasonNumber: se?.seasonNumber ?? null,
    episodeNumber: ep?.episodeNumber ?? null,
    episodeTitle: ep?.title ?? null,
    sceneNumber: sc?.sceneNumber ?? null,
    sceneHeading: sc?.heading ?? null,
    characterName: ch?.name ?? null,
    updatedAt: row.updatedAt,
  };
}

export function createContinuityEntry(
  ctx: ActiveVaultContext,
  input: CreateContinuityEntryInput
): ContinuityEntryDto {
  assertOwnedProject(ctx, input.projectId);
  const now = new Date().toISOString();
  const status = input.status ?? "open";
  const id = createId();

  ctx.db
    .insert(continuityEntries)
    .values({
      id,
      projectId: input.projectId,
      seasonId: input.seasonId ?? null,
      episodeId: input.episodeId ?? null,
      sceneId: input.sceneId ?? null,
      characterId: input.characterId ?? null,
      category: input.category ?? "prop",
      title: input.title.trim(),
      details: (input.details ?? "").trim(),
      status,
      severity: input.severity ?? "medium",
      resolvedAt: status === "resolved" ? now : null,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return resolveSingleContinuityEntryDto(ctx, id);
}

export function updateContinuityEntry(
  ctx: ActiveVaultContext,
  input: UpdateContinuityEntryInput
): ContinuityEntryDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(continuityEntries)
    .where(
      and(
        eq(continuityEntries.id, input.id),
        eq(continuityEntries.projectId, input.projectId),
        isNull(continuityEntries.deletedAt)
      )
    )
    .get();
  if (!existing) throw new Error("Continuity entry not found");

  const now = new Date().toISOString();
  const nextStatus = input.status ?? normalizeStatus(existing.status);
  let nextResolvedAt = existing.resolvedAt;
  if (nextStatus === "resolved" && existing.status !== "resolved") {
    nextResolvedAt = now;
  } else if (nextStatus !== "resolved" && existing.status === "resolved") {
    nextResolvedAt = null;
  }

  ctx.db
    .update(continuityEntries)
    .set({
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.details !== undefined ? { details: input.details.trim() } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.severity !== undefined ? { severity: input.severity } : {}),
      ...(input.seasonId !== undefined ? { seasonId: input.seasonId } : {}),
      ...(input.episodeId !== undefined ? { episodeId: input.episodeId } : {}),
      ...(input.sceneId !== undefined ? { sceneId: input.sceneId } : {}),
      ...(input.characterId !== undefined
        ? { characterId: input.characterId }
        : {}),
      resolvedAt: nextResolvedAt,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(continuityEntries.id, existing.id))
    .run();

  return resolveSingleContinuityEntryDto(ctx, existing.id);
}

export function deleteContinuityEntry(
  ctx: ActiveVaultContext,
  projectId: string,
  entryId: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const now = new Date().toISOString();
  ctx.db
    .update(continuityEntries)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(continuityEntries.id, entryId),
        eq(continuityEntries.projectId, projectId),
        isNull(continuityEntries.deletedAt)
      )
    )
    .run();
  return { deleted: true };
}

/**
 * Deterministic Zero-AI Rule Checker:
 * 1) Unregistered dialogue speakers missing from Character Database.
 * 2) Open High/Critical continuity issues.
 * 3) Chronological regressions along consecutive linked screenplay scenes.
 */
export function checkContinuityWarnings(
  ctx: ActiveVaultContext,
  projectId: string
): ContinuityWarningDto[] {
  const proj = assertOwnedProject(ctx, projectId);
  const warnings: ContinuityWarningDto[] = [];

  const charRows = listProjectCharacterRows(ctx, projectId);
  const registeredKeys = new Set<string>();
  for (const c of charRows) {
    registeredKeys.add(normalizeNameKey(c.name));
    if (c.nickname.trim()) registeredKeys.add(normalizeNameKey(c.nickname));
  }

  const spRows = ctx.db
    .select()
    .from(screenplays)
    .where(and(eq(screenplays.projectId, projectId), isNull(screenplays.deletedAt)))
    .all();

  if (spRows.length > 0) {
    const spIds = spRows.map((s) => s.id);
    const cues = ctx.db
      .select({
        content: scriptElements.content,
        sceneId: scriptElements.sceneId,
      })
      .from(scriptElements)
      .where(
        and(
          inArray(scriptElements.screenplayId, spIds),
          eq(scriptElements.type, "character")
        )
      )
      .all();

    const unknownCues = new Map<
      string,
      { displayName: string; sceneId: string | undefined }
    >();
    for (const cue of cues) {
      const displayName = normalizeCharacterCueName(cue.content);
      const key = normalizeNameKey(displayName);
      if (!key || registeredKeys.has(key)) continue;
      if (!unknownCues.has(key)) {
        unknownCues.set(key, {
          displayName,
          sceneId: cue.sceneId ?? undefined,
        });
      }
    }

    for (const item of unknownCues.values()) {
      warnings.push({
        code: "UNREGISTERED_SPEAKER",
        severity: "low",
        title: item.displayName,
        description: `Character cue "${item.displayName}" speaks in script without a Character Database profile.`,
        characterName: item.displayName,
        sceneId: item.sceneId,
      });
    }

    // Timeline order shift check (skip for intentional non_linear structures)
    if (proj.structureType !== "non_linear") {
      const timelineRows = ctx.db
        .select()
        .from(timelineEvents)
        .where(eq(timelineEvents.projectId, projectId))
        .all();
      const chronByScene = new Map<string, number>();
      for (const ev of timelineRows) {
        if (!ev.sceneId) continue;
        if (!chronByScene.has(ev.sceneId)) {
          chronByScene.set(ev.sceneId, ev.chronologyOrder);
        }
      }

      for (const sp of spRows) {
        const spScenes = ctx.db
          .select()
          .from(scenes)
          .where(and(eq(scenes.screenplayId, sp.id), isNull(scenes.deletedAt)))
          .orderBy(asc(scenes.sortOrder))
          .all();

        let prevChron: number | null = null;
        let prevHeading = "";
        for (const sc of spScenes) {
          const chron = chronByScene.get(sc.id);
          if (chron === undefined) continue;
          if (prevChron !== null && chron < prevChron) {
            warnings.push({
              code: "TIMELINE_ORDER_SHIFT",
              severity: "medium",
              title: sc.heading || `Scene ${sc.sceneNumber}`,
              description: `Chronology #${chron} follows "${prevHeading}" (#${prevChron}) in "${sp.title}". Verify intentional flashback or update Timeline.`,
              sceneId: sc.id,
            });
          }
          prevChron = chron;
          prevHeading = sc.heading || `Scene ${sc.sceneNumber}`;
        }
      }
    }
  }

  // Open High / Critical entries
  const severeOpen = ctx.db
    .select()
    .from(continuityEntries)
    .where(
      and(
        eq(continuityEntries.projectId, projectId),
        isNull(continuityEntries.deletedAt)
      )
    )
    .all()
    .filter(
      (e) =>
        normalizeStatus(e.status) !== "resolved" &&
        (e.severity === "high" || e.severity === "critical")
    );

  for (const e of severeOpen) {
    warnings.push({
      code: "OPEN_HIGH_SEVERITY",
      severity: normalizeSeverity(e.severity),
      title: e.title,
      description: e.details || `Severity: ${e.severity} (${e.category})`,
      entryId: e.id,
      sceneId: e.sceneId ?? undefined,
    });
  }

  return warnings;
}
