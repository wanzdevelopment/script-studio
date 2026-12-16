import { createId } from "@paralleldrive/cuid2";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type {
  CreateProjectInput,
  DashboardSummaryDto,
  ListProjectsInput,
  ProjectDetailDto,
  ProjectListItemDto,
  ProjectSettingsDto,
  UpdateProjectInput,
} from "@shared/contracts/project.contract";
import {
  buildDefaultProjectSettings,
  defaultStructureForProjectType,
  FONT_FAMILIES,
  isEpisodicProjectType,
  MarginsSchema,
  PAPER_SIZES,
  safeJsonParse,
  VietnameseFormatConfigSchema,
  type FontFamily,
  type PaperSize,
  type ScriptFormat,
} from "@shared/domain/enums";
import {
  characterRelationships,
  characters,
  documents,
  documentVersions,
  episodes,
  notes,
  projectCharacters,
  projects,
  projectSettings,
  sceneCharacters,
  scenes,
  screenplays,
  screenplayVersions,
  scriptElements,
  seasons,
  storyBeats,
  storyBibles,
  storyElements,
  storyStructures,
  timelineEvents,
  users,
} from "@main/database/schema";
import { runInTransaction } from "@main/database/transaction";
import { deleteAssetFile } from "@main/filesystem/asset-storage";
import { includesViCI } from "@main/services/text-search";
import type { ActiveVaultContext } from "@main/services/vault.service";

function toAssetUrl(attachmentId: string | null | undefined): string | null {
  return attachmentId ? `ss-asset://attachment/${attachmentId}` : null;
}

function getProjectCounts(
  ctx: ActiveVaultContext,
  projectId: string
): { documents: number; screenplays: number; seasons: number } {
  const docsRow = ctx.sqlite
    .prepare(
      "SELECT COUNT(*) AS count FROM documents WHERE project_id = ? AND deleted_at IS NULL AND is_archived = 0"
    )
    .get(projectId) as { count: number };
  const spsRow = ctx.sqlite
    .prepare(
      "SELECT COUNT(*) AS count FROM screenplays WHERE project_id = ? AND deleted_at IS NULL"
    )
    .get(projectId) as { count: number };
  const seasonsRow = ctx.sqlite
    .prepare(
      "SELECT COUNT(*) AS count FROM seasons WHERE project_id = ? AND deleted_at IS NULL"
    )
    .get(projectId) as { count: number };

  return {
    documents: docsRow.count,
    screenplays: spsRow.count,
    seasons: seasonsRow.count,
  };
}

function mapProjectListItem(
  ctx: ActiveVaultContext,
  row: typeof projects.$inferSelect
): ProjectListItemDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    projectType: row.projectType,
    genre: row.genre,
    writingLanguage: row.writingLanguage,
    targetMarket: row.targetMarket,
    scriptFormat: row.scriptFormat,
    shortDescription: row.shortDescription,
    logline: row.logline,
    status: row.status,
    coverImageAttachmentId: row.coverImageAttachmentId,
    coverAssetUrl: toAssetUrl(row.coverImageAttachmentId),
    structureType: row.structureType,
    isArchived: row.isArchived,
    archivedAt: row.archivedAt,
    deletedAt: row.deletedAt,
    lastOpenedAt: row.lastOpenedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    _count: getProjectCounts(ctx, row.id),
  };
}

function mapSettingsRow(
  row: typeof projectSettings.$inferSelect
): ProjectSettingsDto {
  const marginsParsed = MarginsSchema.safeParse(
    safeJsonParse(row.marginsJson, {})
  );
  const vnParsed = VietnameseFormatConfigSchema.safeParse(
    safeJsonParse(row.vietnameseFormatConfigJson, {})
  );

  return {
    id: row.id,
    projectId: row.projectId,
    paperSize: row.paperSize,
    fontFamily: row.fontFamily,
    fontSizePt: row.fontSizePt,
    lineHeight: row.lineHeight,
    margins: marginsParsed.success
      ? marginsParsed.data
      : MarginsSchema.parse({}),
    sceneNumberingRule: row.sceneNumberingRule,
    headingStyleRule: row.headingStyleRule,
    vietnameseFormatConfig: vnParsed.success
      ? vnParsed.data
      : VietnameseFormatConfigSchema.parse({}),
    minutesPerPageEstimate: row.minutesPerPageEstimate,
  };
}

export function getDashboardSummary(
  ctx: ActiveVaultContext
): DashboardSummaryDto {
  const activeProjects = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.deletedAt),
        eq(projects.isArchived, false)
      )
    )
    .orderBy(desc(projects.updatedAt))
    .all();

  const recentProjectsSorted = [...activeProjects].sort((a, b) => {
    const aKey = a.lastOpenedAt ?? a.updatedAt;
    const bKey = b.lastOpenedAt ?? b.updatedAt;
    return bKey.localeCompare(aKey);
  });

  const newestProjectsSorted = [...activeProjects].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  const activeDocs = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, ctx.workspaceId),
        isNull(documents.deletedAt),
        eq(documents.isArchived, false)
      )
    )
    .orderBy(desc(documents.updatedAt))
    .all();

  const projectTitleMap = new Map(activeProjects.map((p) => [p.id, p.title]));

  const spCountRow = ctx.sqlite
    .prepare(
      `SELECT COUNT(*) AS count FROM screenplays s
       INNER JOIN projects p ON s.project_id = p.id
       WHERE p.workspace_id = ? AND p.deleted_at IS NULL AND s.deleted_at IS NULL`
    )
    .get(ctx.workspaceId) as { count: number };

  const sceneCountRow = ctx.sqlite
    .prepare(
      `SELECT COUNT(*) AS count FROM scenes sc
       INNER JOIN screenplays s ON sc.screenplay_id = s.id
       INNER JOIN projects p ON s.project_id = p.id
       WHERE p.workspace_id = ? AND p.deleted_at IS NULL AND s.deleted_at IS NULL AND sc.deleted_at IS NULL`
    )
    .get(ctx.workspaceId) as { count: number };

  return {
    totalActiveProjects: activeProjects.length,
    totalActiveDocuments: activeDocs.length,
    totalScreenplays: spCountRow.count,
    totalScenes: sceneCountRow.count,
    recentProjects: recentProjectsSorted
      .slice(0, 6)
      .map((p) => mapProjectListItem(ctx, p)),
    newestProjects: newestProjectsSorted
      .slice(0, 6)
      .map((p) => mapProjectListItem(ctx, p)),
    recentDocuments: activeDocs.slice(0, 6).map((d) => ({
      id: d.id,
      title: d.title,
      docType: d.docType,
      projectId: d.projectId,
      projectTitle: d.projectId ? projectTitleMap.get(d.projectId) ?? null : null,
      updatedAt: d.updatedAt,
    })),
  };
}

export function listProjects(
  ctx: ActiveVaultContext,
  input?: ListProjectsInput
): ProjectListItemDto[] {
  const archived = input?.archived ?? false;
  const sort = input?.sort ?? "updated_desc";
  const q = (input?.q ?? "").trim();
  const projectType = (input?.projectType ?? "").trim();
  const status = (input?.status ?? "").trim();

  const rows = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.deletedAt),
        eq(projects.isArchived, archived)
      )
    )
    .all();

  const filtered = rows.filter((p) => {
    if (projectType && projectType !== "all" && p.projectType !== projectType) {
      return false;
    }
    if (status && status !== "all" && p.status !== status) {
      return false;
    }
    if (
      q &&
      !includesViCI(p.title, q) &&
      !includesViCI(p.genre, q) &&
      !includesViCI(p.logline, q) &&
      !includesViCI(p.shortDescription, q)
    ) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sort === "created_desc") return b.createdAt.localeCompare(a.createdAt);
    if (sort === "title_asc") return a.title.localeCompare(b.title, "vi");
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return filtered.map((p) => mapProjectListItem(ctx, p));
}

export function createProject(
  ctx: ActiveVaultContext,
  input: CreateProjectInput
): ProjectDetailDto {
  const user = ctx.db
    .select()
    .from(users)
    .where(eq(users.id, ctx.userId))
    .get();

  const resolvedFormat: ScriptFormat =
    input.scriptFormat ??
    (user?.defaultScriptFormat === "vietnamese_custom"
      ? "vietnamese_custom"
      : "international");
  const resolvedWritingLang =
    input.writingLanguage?.trim() || user?.defaultWritingLanguage || "vi";
  const resolvedProjectType = input.projectType ?? "feature_film";
  const structureType = defaultStructureForProjectType(resolvedProjectType);
  const defaults = buildDefaultProjectSettings(resolvedFormat);

  if (
    user &&
    (PAPER_SIZES as readonly string[]).includes(user.defaultPaperSize) &&
    (resolvedFormat === user.defaultScriptFormat ||
      user.defaultPaperSize !== "us_letter")
  ) {
    defaults.paperSize = user.defaultPaperSize as PaperSize;
  }
  if (
    user &&
    (FONT_FAMILIES as readonly string[]).includes(user.defaultFont) &&
    (resolvedFormat === user.defaultScriptFormat ||
      user.defaultFont !== "courier_prime")
  ) {
    defaults.fontFamily = user.defaultFont as FontFamily;
  }

  const now = new Date().toISOString();
  const projectId = createId();

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .insert(projects)
      .values({
        id: projectId,
        workspaceId: ctx.workspaceId,
        title: input.title,
        projectType: resolvedProjectType,
        genre: input.genre ?? "",
        writingLanguage: resolvedWritingLang,
        targetMarket: input.targetMarket ?? "",
        scriptFormat: resolvedFormat,
        shortDescription: input.shortDescription ?? "",
        logline: input.logline ?? "",
        status: input.status ?? "idea",
        structureType,
        customStructureJson: "{}",
        isArchived: false,
        lastOpenedAt: now,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
        deviceId: "",
      })
      .run();

    ctx.db
      .insert(projectSettings)
      .values({
        id: createId(),
        projectId,
        paperSize: defaults.paperSize,
        fontFamily: defaults.fontFamily,
        fontSizePt: defaults.fontSizePt,
        lineHeight: defaults.lineHeight,
        marginsJson: defaults.marginsJson,
        sceneNumberingRule: defaults.sceneNumberingRule,
        headingStyleRule: defaults.headingStyleRule,
        vietnameseFormatConfigJson: defaults.vietnameseFormatConfigJson,
        minutesPerPageEstimate: defaults.minutesPerPageEstimate,
        customElementsJson: "[]",
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    ctx.db
      .insert(storyBibles)
      .values({
        id: createId(),
        projectId,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    if (isEpisodicProjectType(resolvedProjectType)) {
      ctx.db
        .insert(seasons)
        .values({
          id: createId(),
          projectId,
          seasonNumber: 1,
          title: resolvedWritingLang === "en" ? "Season 1" : "Mùa 1",
          sortOrder: 1,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
    } else {
      const screenplayId = createId();
      const versionId = createId();

      ctx.db
        .insert(screenplays)
        .values({
          id: screenplayId,
          projectId,
          title: input.title,
          formatStandard: resolvedFormat,
          currentVersionId: versionId,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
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
          snapshotJson: "[]",
          createdAt: now,
        })
        .run();
    }
  });

  const detail = getProjectDetail(ctx, projectId);
  if (!detail) {
    throw new Error("Failed to load created project");
  }
  return detail;
}

export function getProjectDetail(
  ctx: ActiveVaultContext,
  projectId: string
): ProjectDetailDto | null {
  const existing = ctx.db
    .select()
    .from(projects)
    .where(
      and(eq(projects.id, projectId), eq(projects.workspaceId, ctx.workspaceId))
    )
    .get();
  if (!existing) return null;

  const now = new Date().toISOString();
  ctx.db
    .update(projects)
    .set({ lastOpenedAt: now })
    .where(eq(projects.id, projectId))
    .run();

  const settingsRow = ctx.db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, projectId))
    .get();

  const spRows = ctx.db
    .select()
    .from(screenplays)
    .where(and(eq(screenplays.projectId, projectId), isNull(screenplays.deletedAt)))
    .orderBy(asc(screenplays.createdAt))
    .all();

  const seasonRows = ctx.db
    .select()
    .from(seasons)
    .where(and(eq(seasons.projectId, projectId), isNull(seasons.deletedAt)))
    .orderBy(asc(seasons.sortOrder))
    .all();

  const episodeRows = ctx.db
    .select()
    .from(episodes)
    .where(and(eq(episodes.projectId, projectId), isNull(episodes.deletedAt)))
    .orderBy(asc(episodes.sortOrder))
    .all();

  const docRows = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.projectId, projectId),
        isNull(documents.deletedAt),
        eq(documents.isArchived, false)
      )
    )
    .orderBy(desc(documents.updatedAt))
    .all();

  return {
    id: existing.id,
    workspaceId: existing.workspaceId,
    title: existing.title,
    projectType: existing.projectType,
    genre: existing.genre,
    writingLanguage: existing.writingLanguage,
    targetMarket: existing.targetMarket,
    scriptFormat: existing.scriptFormat,
    shortDescription: existing.shortDescription,
    logline: existing.logline,
    status: existing.status,
    coverImageAttachmentId: existing.coverImageAttachmentId,
    coverAssetUrl: toAssetUrl(existing.coverImageAttachmentId),
    structureType: existing.structureType,
    customStructureJson: existing.customStructureJson,
    isArchived: existing.isArchived,
    archivedAt: existing.archivedAt,
    deletedAt: existing.deletedAt,
    lastOpenedAt: now,
    createdAt: existing.createdAt,
    updatedAt: existing.updatedAt,
    settings: settingsRow ? mapSettingsRow(settingsRow) : null,
    screenplays: spRows.map((s) => ({
      id: s.id,
      title: s.title,
      formatStandard: s.formatStandard,
      pageCount: s.pageCount,
      wordCount: s.wordCount,
      sceneCount: s.sceneCount,
      estimatedRuntimeMin: s.estimatedRuntimeMin,
      updatedAt: s.updatedAt,
    })),
    seasons: seasonRows.map((sea) => ({
      id: sea.id,
      seasonNumber: sea.seasonNumber,
      title: sea.title,
      episodes: episodeRows
        .filter((ep) => ep.seasonId === sea.id)
        .map((ep) => ({
          id: ep.id,
          episodeNumber: ep.episodeNumber,
          title: ep.title,
          status: ep.status,
        })),
    })),
    documents: docRows.map((d) => ({
      id: d.id,
      title: d.title,
      docType: d.docType,
      currentRevision: d.currentRevision,
      updatedAt: d.updatedAt,
    })),
  };
}

export function updateProject(
  ctx: ActiveVaultContext,
  input: UpdateProjectInput
): ProjectDetailDto {
  const existing = ctx.db
    .select()
    .from(projects)
    .where(
      and(eq(projects.id, input.id), eq(projects.workspaceId, ctx.workspaceId))
    )
    .get();
  if (!existing) {
    throw new Error("Project not found");
  }

  if (input.coverImageAttachmentId) {
    const att = ctx.sqlite
      .prepare("SELECT id FROM attachments WHERE id = ? AND workspace_id = ?")
      .get(input.coverImageAttachmentId, ctx.workspaceId);
    if (!att) {
      throw new Error("Cover attachment not found");
    }
  }

  const now = new Date().toISOString();

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .update(projects)
      .set({
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.projectType !== undefined
          ? { projectType: input.projectType }
          : {}),
        ...(input.genre !== undefined ? { genre: input.genre } : {}),
        ...(input.writingLanguage !== undefined
          ? { writingLanguage: input.writingLanguage }
          : {}),
        ...(input.targetMarket !== undefined
          ? { targetMarket: input.targetMarket }
          : {}),
        ...(input.scriptFormat !== undefined
          ? { scriptFormat: input.scriptFormat }
          : {}),
        ...(input.shortDescription !== undefined
          ? { shortDescription: input.shortDescription }
          : {}),
        ...(input.logline !== undefined ? { logline: input.logline } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.structureType !== undefined
          ? { structureType: input.structureType }
          : {}),
        ...(input.customStructureJson !== undefined
          ? { customStructureJson: input.customStructureJson }
          : {}),
        ...(input.coverImageAttachmentId !== undefined
          ? { coverImageAttachmentId: input.coverImageAttachmentId }
          : {}),
        updatedAt: now,
        revisionClock: existing.revisionClock + 1,
      })
      .where(eq(projects.id, existing.id))
      .run();

    if (input.settings) {
      const s = input.settings;
      const currentSettings = ctx.db
        .select()
        .from(projectSettings)
        .where(eq(projectSettings.projectId, existing.id))
        .get();

      if (currentSettings) {
        ctx.db
          .update(projectSettings)
          .set({
            ...(s.paperSize !== undefined ? { paperSize: s.paperSize } : {}),
            ...(s.fontFamily !== undefined ? { fontFamily: s.fontFamily } : {}),
            ...(s.fontSizePt !== undefined ? { fontSizePt: s.fontSizePt } : {}),
            ...(s.lineHeight !== undefined ? { lineHeight: s.lineHeight } : {}),
            ...(s.margins !== undefined
              ? { marginsJson: JSON.stringify(MarginsSchema.parse(s.margins)) }
              : {}),
            ...(s.sceneNumberingRule !== undefined
              ? { sceneNumberingRule: s.sceneNumberingRule }
              : {}),
            ...(s.headingStyleRule !== undefined
              ? { headingStyleRule: s.headingStyleRule }
              : {}),
            ...(s.minutesPerPageEstimate !== undefined
              ? { minutesPerPageEstimate: s.minutesPerPageEstimate }
              : {}),
            ...(s.vietnameseFormatConfig !== undefined
              ? {
                  vietnameseFormatConfigJson: JSON.stringify(
                    s.vietnameseFormatConfig
                  ),
                }
              : {}),
            updatedAt: now,
            revisionClock: currentSettings.revisionClock + 1,
          })
          .where(eq(projectSettings.projectId, existing.id))
          .run();
      } else {
        ctx.db
          .insert(projectSettings)
          .values({
            id: createId(),
            projectId: existing.id,
            paperSize: s.paperSize ?? "us_letter",
            fontFamily: s.fontFamily ?? "courier_prime",
            fontSizePt: s.fontSizePt ?? 12,
            lineHeight: s.lineHeight ?? 1.0,
            marginsJson: s.margins
              ? JSON.stringify(MarginsSchema.parse(s.margins))
              : "{}",
            sceneNumberingRule: s.sceneNumberingRule ?? "auto_numeric",
            headingStyleRule: s.headingStyleRule ?? "uppercase",
            minutesPerPageEstimate: s.minutesPerPageEstimate ?? 1.0,
            vietnameseFormatConfigJson: s.vietnameseFormatConfig
              ? JSON.stringify(s.vietnameseFormatConfig)
              : "{}",
            customElementsJson: "[]",
            createdAt: now,
            updatedAt: now,
            revisionClock: 1,
          })
          .run();
      }
    }
  });

  const updated = getProjectDetail(ctx, existing.id);
  if (!updated) throw new Error("Project not found after update");
  return updated;
}

export function archiveProject(
  ctx: ActiveVaultContext,
  projectId: string,
  archived: boolean
): ProjectListItemDto {
  const existing = ctx.db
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
  if (!existing) throw new Error("Project not found");

  const now = new Date().toISOString();
  ctx.db
    .update(projects)
    .set({
      isArchived: archived,
      archivedAt: archived ? now : null,
      status: archived
        ? "archived"
        : existing.status === "archived"
          ? "in_development"
          : existing.status,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(projects.id, projectId))
    .run();

  const updated = ctx.db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .get()!;
  return mapProjectListItem(ctx, updated);
}

export function restoreProject(
  ctx: ActiveVaultContext,
  projectId: string
): ProjectListItemDto {
  const existing = ctx.db
    .select()
    .from(projects)
    .where(
      and(eq(projects.id, projectId), eq(projects.workspaceId, ctx.workspaceId))
    )
    .get();
  if (!existing) throw new Error("Project not found");

  const now = new Date().toISOString();
  ctx.db
    .update(projects)
    .set({
      deletedAt: null,
      isArchived: false,
      archivedAt: null,
      status: existing.status === "archived" ? "in_development" : existing.status,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(projects.id, projectId))
    .run();

  const updated = ctx.db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .get()!;
  return mapProjectListItem(ctx, updated);
}

export async function deleteProject(
  ctx: ActiveVaultContext,
  projectId: string,
  permanent = false
): Promise<{ deleted: true; permanent: boolean }> {
  const existing = ctx.db
    .select()
    .from(projects)
    .where(
      and(eq(projects.id, projectId), eq(projects.workspaceId, ctx.workspaceId))
    )
    .get();
  if (!existing) throw new Error("Project not found");

  if (!permanent) {
    const now = new Date().toISOString();
    ctx.db
      .update(projects)
      .set({
        deletedAt: now,
        updatedAt: now,
        revisionClock: existing.revisionClock + 1,
      })
      .where(eq(projects.id, projectId))
      .run();
    return { deleted: true, permanent: false };
  }

  const assetRows = ctx.sqlite
    .prepare(
      `SELECT id, storage_path FROM attachments
       WHERE workspace_id = ? AND (project_id = ? OR id = ?)`
    )
    .all(
      ctx.workspaceId,
      projectId,
      existing.coverImageAttachmentId ?? ""
    ) as Array<{ id: string; storage_path: string }>;

  runInTransaction(ctx.sqlite, () => {
    for (const att of assetRows) {
      ctx.sqlite.prepare("DELETE FROM attachments WHERE id = ?").run(att.id);
    }
    ctx.db.delete(projects).where(eq(projects.id, projectId)).run();
  });

  for (const att of assetRows) {
    await deleteAssetFile(ctx.paths.assetsDir, att.storage_path);
  }

  return { deleted: true, permanent: true };
}

function remapIdArrayJson(
  rawJson: string | null | undefined,
  idMap: Map<string, string>
): string {
  const arr = safeJsonParse<string[]>(rawJson, []);
  if (!Array.isArray(arr)) return "[]";
  return JSON.stringify(arr.map((id) => idMap.get(id) ?? id));
}

export function duplicateProject(
  ctx: ActiveVaultContext,
  projectId: string,
  uiLanguage: "vi" | "en" = "vi"
): ProjectDetailDto {
  const source = ctx.db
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
  if (!source) throw new Error("Project not found");

  const copySuffix = uiLanguage === "en" ? " (Copy)" : " (Bản sao)";
  const now = new Date().toISOString();
  const newProjectId = createId();

  const sourceSettings = ctx.db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, source.id))
    .get();
  const sourceBible = ctx.db
    .select()
    .from(storyBibles)
    .where(eq(storyBibles.projectId, source.id))
    .get();
  const sourceStoryEls = ctx.db
    .select()
    .from(storyElements)
    .where(
      and(
        eq(storyElements.projectId, source.id),
        isNull(storyElements.deletedAt)
      )
    )
    .orderBy(asc(storyElements.sortOrder))
    .all();
  const sourceChars = ctx.db
    .select()
    .from(characters)
    .where(and(eq(characters.projectId, source.id), isNull(characters.deletedAt)))
    .all();
  const sourceProjChars = ctx.db
    .select()
    .from(projectCharacters)
    .where(eq(projectCharacters.projectId, source.id))
    .all();
  const sourceRels = ctx.db
    .select()
    .from(characterRelationships)
    .where(eq(characterRelationships.projectId, source.id))
    .all();
  const sourceSeasons = ctx.db
    .select()
    .from(seasons)
    .where(and(eq(seasons.projectId, source.id), isNull(seasons.deletedAt)))
    .orderBy(asc(seasons.sortOrder))
    .all();
  const sourceEpisodes = ctx.db
    .select()
    .from(episodes)
    .where(and(eq(episodes.projectId, source.id), isNull(episodes.deletedAt)))
    .orderBy(asc(episodes.sortOrder))
    .all();
  const sourceScreenplays = ctx.db
    .select()
    .from(screenplays)
    .where(and(eq(screenplays.projectId, source.id), isNull(screenplays.deletedAt)))
    .orderBy(asc(screenplays.createdAt))
    .all();
  const sourceStructures = ctx.db
    .select()
    .from(storyStructures)
    .where(eq(storyStructures.projectId, source.id))
    .all();
  const sourceBeats = ctx.db
    .select()
    .from(storyBeats)
    .where(eq(storyBeats.projectId, source.id))
    .orderBy(asc(storyBeats.sortOrder))
    .all();
  const sourceTimeline = ctx.db
    .select()
    .from(timelineEvents)
    .where(eq(timelineEvents.projectId, source.id))
    .orderBy(asc(timelineEvents.chronologyOrder))
    .all();
  const sourceDocs = ctx.db
    .select()
    .from(documents)
    .where(and(eq(documents.projectId, source.id), isNull(documents.deletedAt)))
    .all();
  const sourceNotes = ctx.db
    .select()
    .from(notes)
    .where(and(eq(notes.projectId, source.id), isNull(notes.deletedAt)))
    .all();

  runInTransaction(ctx.sqlite, () => {
    const episodeIdMap = new Map<string, string>();
    const sceneIdMap = new Map<string, string>();
    const storyElementIdMap = new Map<string, string>();
    const charIdMap = new Map<string, string>();
    const structureIdMap = new Map<string, string>();

    ctx.db
      .insert(projects)
      .values({
        id: newProjectId,
        workspaceId: ctx.workspaceId,
        title: `${source.title}${copySuffix}`,
        projectType: source.projectType,
        genre: source.genre,
        writingLanguage: source.writingLanguage,
        targetMarket: source.targetMarket,
        scriptFormat: source.scriptFormat,
        shortDescription: source.shortDescription,
        logline: source.logline,
        status: source.status === "archived" ? "in_development" : source.status,
        structureType: source.structureType,
        customStructureJson: source.customStructureJson,
        isArchived: false,
        lastOpenedAt: now,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
        deviceId: "",
      })
      .run();

    if (sourceSettings) {
      ctx.db
        .insert(projectSettings)
        .values({
          id: createId(),
          projectId: newProjectId,
          paperSize: sourceSettings.paperSize,
          fontFamily: sourceSettings.fontFamily,
          fontSizePt: sourceSettings.fontSizePt,
          lineHeight: sourceSettings.lineHeight,
          marginsJson: sourceSettings.marginsJson,
          sceneNumberingRule: sourceSettings.sceneNumberingRule,
          headingStyleRule: sourceSettings.headingStyleRule,
          vietnameseFormatConfigJson: sourceSettings.vietnameseFormatConfigJson,
          minutesPerPageEstimate: sourceSettings.minutesPerPageEstimate,
          customElementsJson: sourceSettings.customElementsJson,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
    }

    if (sourceBible) {
      const clonedSbId = createId();
      ctx.db
        .insert(storyBibles)
        .values({
          id: clonedSbId,
          projectId: newProjectId,
          worldOverview: sourceBible.worldOverview,
          spatialSetting: sourceBible.spatialSetting,
          temporalSetting: sourceBible.temporalSetting,
          history: sourceBible.history,
          worldRules: sourceBible.worldRules,
          culture: sourceBible.culture,
          society: sourceBible.society,
          politics: sourceBible.politics,
          scienceTech: sourceBible.scienceTech,
          specialLaws: sourceBible.specialLaws,
          mainTheme: sourceBible.mainTheme,
          subThemes: sourceBible.subThemes,
          message: sourceBible.message,
          ideologicalConflict: sourceBible.ideologicalConflict,
          storyRules: sourceBible.storyRules,
          powerLimits: sourceBible.powerLimits,
          supernaturalLaws: sourceBible.supernaturalLaws,
          specialConditions: sourceBible.specialConditions,
          nonNegotiableCanon: sourceBible.nonNegotiableCanon,
          customSectionsJson: sourceBible.customSectionsJson,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();

      for (const se of sourceStoryEls) {
        const clonedElId = createId();
        ctx.db
          .insert(storyElements)
          .values({
            id: clonedElId,
            storyBibleId: clonedSbId,
            projectId: newProjectId,
            category: se.category,
            title: se.title,
            summary: se.summary,
            content: se.content,
            metadataJson: se.metadataJson,
            sortOrder: se.sortOrder,
            createdAt: now,
            updatedAt: now,
            revisionClock: 1,
          })
          .run();
        storyElementIdMap.set(se.id, clonedElId);
      }
    }

    for (const ch of sourceChars) {
      if (ch.isUniverseShared) {
        charIdMap.set(ch.id, ch.id);
        ctx.db
          .insert(projectCharacters)
          .values({
            id: createId(),
            projectId: newProjectId,
            characterId: ch.id,
            createdAt: now,
          })
          .onConflictDoNothing()
          .run();
      } else {
        const clonedCharId = createId();
        ctx.db
          .insert(characters)
          .values({
            id: clonedCharId,
            workspaceId: ctx.workspaceId,
            projectId: newProjectId,
            name: ch.name,
            nickname: ch.nickname,
            age: ch.age,
            gender: ch.gender,
            occupation: ch.occupation,
            role: ch.role,
            species: ch.species,
            firstAppearance: ch.firstAppearance,
            physicalProfileJson: ch.physicalProfileJson,
            psychologicalProfileJson: ch.psychologicalProfileJson,
            developmentProfileJson: ch.developmentProfileJson,
            isUniverseShared: false,
            universeTag: ch.universeTag,
            createdAt: now,
            updatedAt: now,
            revisionClock: 1,
          })
          .run();
        charIdMap.set(ch.id, clonedCharId);
      }
    }

    for (const pc of sourceProjChars) {
      if (charIdMap.has(pc.characterId)) continue;
      charIdMap.set(pc.characterId, pc.characterId);
      ctx.db
        .insert(projectCharacters)
        .values({
          id: createId(),
          projectId: newProjectId,
          characterId: pc.characterId,
          roleInProject: pc.roleInProject,
          notes: pc.notes,
          createdAt: now,
        })
        .onConflictDoNothing()
        .run();
    }

    for (const rel of sourceRels) {
      const srcId = charIdMap.get(rel.sourceCharacterId);
      const tgtId = charIdMap.get(rel.targetCharacterId);
      if (!srcId || !tgtId || srcId === tgtId) continue;
      ctx.db
        .insert(characterRelationships)
        .values({
          id: createId(),
          projectId: newProjectId,
          sourceCharacterId: srcId,
          targetCharacterId: tgtId,
          relationshipType: rel.relationshipType,
          customLabel: rel.customLabel,
          description: rel.description,
          isBidirectional: rel.isBidirectional,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
    }

    for (const season of sourceSeasons) {
      const clonedSeasonId = createId();
      ctx.db
        .insert(seasons)
        .values({
          id: clonedSeasonId,
          projectId: newProjectId,
          seasonNumber: season.seasonNumber,
          title: season.title,
          logline: season.logline,
          synopsis: season.synopsis,
          seasonArc: season.seasonArc,
          notes: season.notes,
          sortOrder: season.sortOrder,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();

      for (const ep of sourceEpisodes.filter((e) => e.seasonId === season.id)) {
        const clonedEpId = createId();
        ctx.db
          .insert(episodes)
          .values({
            id: clonedEpId,
            projectId: newProjectId,
            seasonId: clonedSeasonId,
            episodeNumber: ep.episodeNumber,
            title: ep.title,
            logline: ep.logline,
            synopsis: ep.synopsis,
            mainConflict: ep.mainConflict,
            characterFocusJson: remapIdArrayJson(ep.characterFocusJson, charIdMap),
            storyArc: ep.storyArc,
            status: ep.status,
            notes: ep.notes,
            sortOrder: ep.sortOrder,
            createdAt: now,
            updatedAt: now,
            revisionClock: 1,
          })
          .run();
        episodeIdMap.set(ep.id, clonedEpId);
      }
    }

    for (const sp of sourceScreenplays) {
      const clonedSpId = createId();
      const versionId = createId();

      ctx.db
        .insert(screenplays)
        .values({
          id: clonedSpId,
          projectId: newProjectId,
          episodeId: sp.episodeId ? episodeIdMap.get(sp.episodeId) ?? null : null,
          title: `${sp.title}${copySuffix}`,
          formatStandard: sp.formatStandard,
          currentVersionId: versionId,
          pageCount: sp.pageCount,
          wordCount: sp.wordCount,
          sceneCount: sp.sceneCount,
          estimatedRuntimeMin: sp.estimatedRuntimeMin,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();

      const spScenes = ctx.db
        .select()
        .from(scenes)
        .where(and(eq(scenes.screenplayId, sp.id), isNull(scenes.deletedAt)))
        .orderBy(asc(scenes.sortOrder))
        .all();

      for (const sc of spScenes) {
        const clonedSceneId = createId();
        ctx.db
          .insert(scenes)
          .values({
            id: clonedSceneId,
            screenplayId: clonedSpId,
            sceneNumber: sc.sceneNumber,
            heading: sc.heading,
            intExt: sc.intExt,
            location: sc.location,
            timeOfDay: sc.timeOfDay,
            synopsis: sc.synopsis,
            notes: sc.notes,
            actLabel: sc.actLabel,
            sortOrder: sc.sortOrder,
            createdAt: now,
            updatedAt: now,
            revisionClock: 1,
          })
          .run();
        sceneIdMap.set(sc.id, clonedSceneId);

        const scChars = ctx.db
          .select()
          .from(sceneCharacters)
          .where(eq(sceneCharacters.sceneId, sc.id))
          .all();
        for (const scChar of scChars) {
          const mappedCharId = charIdMap.get(scChar.characterId);
          if (!mappedCharId) continue;
          ctx.db
            .insert(sceneCharacters)
            .values({
              id: createId(),
              sceneId: clonedSceneId,
              characterId: mappedCharId,
              createdAt: now,
            })
            .onConflictDoNothing()
            .run();
        }
      }

      const spElements = ctx.db
        .select()
        .from(scriptElements)
        .where(eq(scriptElements.screenplayId, sp.id))
        .orderBy(asc(scriptElements.sortOrder))
        .all();

      const snapshot: Array<{
        id: string;
        type: string;
        content: string;
        sceneId: string | null;
      }> = [];

      for (const el of spElements) {
        const clonedElId = createId();
        const mappedSceneId = el.sceneId ? sceneIdMap.get(el.sceneId) ?? null : null;
        ctx.db
          .insert(scriptElements)
          .values({
            id: clonedElId,
            screenplayId: clonedSpId,
            sceneId: mappedSceneId,
            type: el.type,
            content: el.content,
            sortOrder: el.sortOrder,
            formattingAttrsJson: el.formattingAttrsJson,
            dualDialogueGroupId: el.dualDialogueGroupId,
            dualDialogueSide: el.dualDialogueSide,
            revisionColor: el.revisionColor,
            revisionMarked: el.revisionMarked,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        snapshot.push({
          id: clonedElId,
          type: el.type,
          content: el.content,
          sceneId: mappedSceneId,
        });
      }

      ctx.db
        .insert(screenplayVersions)
        .values({
          id: versionId,
          screenplayId: clonedSpId,
          versionNumber: 1,
          label: "Draft 1",
          revisionColor: "white",
          isCurrent: true,
          snapshotJson: JSON.stringify(snapshot),
          createdAt: now,
        })
        .run();
    }

    for (const st of sourceStructures) {
      const clonedStId = createId();
      ctx.db
        .insert(storyStructures)
        .values({
          id: clonedStId,
          projectId: newProjectId,
          episodeId: st.episodeId ? episodeIdMap.get(st.episodeId) ?? null : null,
          templateType: st.templateType,
          name: st.name,
          description: st.description,
          sectionsJson: st.sectionsJson,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
      structureIdMap.set(st.id, clonedStId);
    }

    for (const beat of sourceBeats) {
      ctx.db
        .insert(storyBeats)
        .values({
          id: createId(),
          projectId: newProjectId,
          storyStructureId: beat.storyStructureId
            ? structureIdMap.get(beat.storyStructureId) ?? null
            : null,
          episodeId: beat.episodeId ? episodeIdMap.get(beat.episodeId) ?? null : null,
          sceneId: beat.sceneId ? sceneIdMap.get(beat.sceneId) ?? null : null,
          sectionKey: beat.sectionKey,
          title: beat.title,
          description: beat.description,
          storyFunction: beat.storyFunction,
          conflict: beat.conflict,
          emotionalChange: beat.emotionalChange,
          characterIdsJson: remapIdArrayJson(beat.characterIdsJson, charIdMap),
          sortOrder: beat.sortOrder,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
    }

    for (const ev of sourceTimeline) {
      ctx.db
        .insert(timelineEvents)
        .values({
          id: createId(),
          projectId: newProjectId,
          episodeId: ev.episodeId ? episodeIdMap.get(ev.episodeId) ?? null : null,
          sceneId: ev.sceneId ? sceneIdMap.get(ev.sceneId) ?? null : null,
          title: ev.title,
          description: ev.description,
          storyDateLabel: ev.storyDateLabel,
          chronologyOrder: ev.chronologyOrder,
          narrativeOrder: ev.narrativeOrder,
          location: ev.location,
          characterIdsJson: remapIdArrayJson(ev.characterIdsJson, charIdMap),
          storylineTrack: ev.storylineTrack,
          notes: ev.notes,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
    }

    for (const doc of sourceDocs) {
      const clonedDocId = createId();
      ctx.db
        .insert(documents)
        .values({
          id: clonedDocId,
          workspaceId: ctx.workspaceId,
          projectId: newProjectId,
          episodeId: doc.episodeId ? episodeIdMap.get(doc.episodeId) ?? null : null,
          characterId: doc.characterId ? charIdMap.get(doc.characterId) ?? null : null,
          sceneId: doc.sceneId ? sceneIdMap.get(doc.sceneId) ?? null : null,
          docType: doc.docType,
          title: doc.title,
          content: doc.content,
          formatMetaJson: doc.formatMetaJson,
          currentRevision: 1,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();

      ctx.db
        .insert(documentVersions)
        .values({
          id: createId(),
          documentId: clonedDocId,
          versionNumber: 1,
          label: "Initial copy",
          content: doc.content,
          createdAt: now,
        })
        .run();
    }

    for (const note of sourceNotes) {
      ctx.db
        .insert(notes)
        .values({
          id: createId(),
          workspaceId: ctx.workspaceId,
          projectId: newProjectId,
          episodeId: note.episodeId ? episodeIdMap.get(note.episodeId) ?? null : null,
          characterId: note.characterId ? charIdMap.get(note.characterId) ?? null : null,
          sceneId: note.sceneId ? sceneIdMap.get(note.sceneId) ?? null : null,
          storyElementId: note.storyElementId
            ? storyElementIdMap.get(note.storyElementId) ?? null
            : null,
          title: note.title,
          content: note.content,
          chapterOrAct: note.chapterOrAct,
          sourceUrl: note.sourceUrl,
          sourceCitation: note.sourceCitation,
          category: note.category,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
    }
  });

  const result = getProjectDetail(ctx, newProjectId);
  if (!result) throw new Error("Failed to load duplicated project");
  return result;
}
