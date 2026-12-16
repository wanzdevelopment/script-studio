import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { LegacyImportReport } from "@shared/contracts/vault.contract";
import { verifyDatabaseIntegrity } from "@main/database/connection";
import { resolveSafeAssetPath } from "@main/filesystem/asset-storage";
import type { ActiveVaultContext } from "@main/services/vault.service";

type LegacyRow = Record<string, unknown>;

function toIsoRequired(value: unknown, fallback = new Date().toISOString()): string {
  const converted = toIsoNullable(value);
  return converted ?? fallback;
}

function toIsoNullable(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const ms = Number(trimmed);
      if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return null;
}

function toBoolInt(value: unknown, defaultValue = 0): number {
  if (value === null || value === undefined) return defaultValue;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return value !== 0 ? 1 : 0;
  if (typeof value === "string") {
    return value === "1" || value.toLowerCase() === "true" ? 1 : 0;
  }
  return defaultValue;
}

function toStr(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function toOptStr(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return String(value);
}

function toInt(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return Math.trunc(n);
  }
  return fallback;
}

function toFloat(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function readLegacyTable(
  legacyDb: Database.Database,
  tableName: string
): LegacyRow[] {
  const exists = legacyDb
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1"
    )
    .get(tableName);
  if (!exists) return [];
  return legacyDb.prepare(`SELECT * FROM "${tableName}"`).all() as LegacyRow[];
}

export function importLegacyPrismaDatabase(
  targetCtx: ActiveVaultContext,
  options: {
    legacyDbPath: string;
    legacyStorageDir?: string;
  }
): LegacyImportReport {
  const legacyDbPath = path.resolve(options.legacyDbPath);
  if (!fs.existsSync(legacyDbPath)) {
    throw new Error(`Legacy database file not found: ${legacyDbPath}`);
  }

  const inferredStorageDir =
    options.legacyStorageDir && options.legacyStorageDir.trim()
      ? path.resolve(options.legacyStorageDir)
      : path.resolve(path.dirname(legacyDbPath), "..", "storage", "uploads");

  const legacyDb = new Database(legacyDbPath, {
    readonly: true,
    fileMustExist: true,
  });

  const importedCounts: Record<string, number> = {};
  let copiedAssets = 0;
  let missingAssets = 0;

  try {
    const targetDb = targetCtx.sqlite;
    const now = new Date().toISOString();

    const runImportTx = targetDb.transaction(() => {
      const track = (key: string, rows: LegacyRow[], insertRow: (r: LegacyRow) => number) => {
        let count = 0;
        for (const r of rows) {
          count += insertRow(r);
        }
        importedCounts[key] = count;
      };

      // 1. User -> users
      const insertUser = targetDb.prepare(`
        INSERT OR IGNORE INTO users (
          id, email, password_hash, display_name, ui_language,
          default_writing_language, default_script_format, default_paper_size,
          default_font, theme, autosave_interval_sec, editor_prefs_json,
          shortcuts_json, export_prefs_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      track("users", readLegacyTable(legacyDb, "User"), (r) =>
        insertUser.run(
          toStr(r.id),
          toStr(r.email),
          toStr(r.passwordHash),
          toStr(r.displayName, "Writer"),
          toStr(r.uiLanguage, "vi"),
          toStr(r.defaultWritingLanguage, "vi"),
          toStr(r.defaultScriptFormat, "international"),
          toStr(r.defaultPaperSize, "us_letter"),
          toStr(r.defaultFont, "courier_prime"),
          toStr(r.theme, "light"),
          toInt(r.autosaveIntervalSec, 5),
          toStr(r.editorPrefsJson, "{}"),
          toStr(r.shortcutsJson, "{}"),
          toStr(r.exportPrefsJson, "{}"),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 2. Workspace -> workspaces
      const insertWorkspace = targetDb.prepare(`
        INSERT OR IGNORE INTO workspaces (
          id, user_id, name, description, created_at, updated_at, revision_clock, device_id
        ) VALUES (?, ?, ?, ?, ?, ?, 1, '')
      `);
      track("workspaces", readLegacyTable(legacyDb, "Workspace"), (r) =>
        insertWorkspace.run(
          toStr(r.id),
          toStr(r.userId),
          toStr(r.name, "Imported Workspace"),
          toStr(r.description),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 3. Project -> projects
      const insertProject = targetDb.prepare(`
        INSERT OR IGNORE INTO projects (
          id, workspace_id, title, project_type, genre, writing_language,
          target_market, script_format, short_description, logline, status,
          cover_image_attachment_id, structure_type, custom_structure_json,
          is_archived, archived_at, deleted_at, last_opened_at,
          created_at, updated_at, revision_clock, device_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '')
      `);
      track("projects", readLegacyTable(legacyDb, "Project"), (r) =>
        insertProject.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toStr(r.title, "Untitled Project"),
          toStr(r.projectType, "feature_film"),
          toStr(r.genre),
          toStr(r.writingLanguage, "vi"),
          toStr(r.targetMarket),
          toStr(r.scriptFormat, "international"),
          toStr(r.shortDescription),
          toStr(r.logline),
          toStr(r.status, "idea"),
          toOptStr(r.coverImageAttachmentId),
          toStr(r.structureType, "three_act"),
          toStr(r.customStructureJson, "{}"),
          toBoolInt(r.isArchived, 0),
          toIsoNullable(r.archivedAt),
          toIsoNullable(r.deletedAt),
          toIsoNullable(r.lastOpenedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 4. ProjectSettings -> project_settings
      const insertProjSettings = targetDb.prepare(`
        INSERT OR IGNORE INTO project_settings (
          id, project_id, paper_size, font_family, font_size_pt, line_height,
          margins_json, scene_numbering_rule, heading_style_rule,
          vietnamese_format_config_json, minutes_per_page_estimate,
          custom_elements_json, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("projectSettings", readLegacyTable(legacyDb, "ProjectSettings"), (r) =>
        insertProjSettings.run(
          toStr(r.id),
          toStr(r.projectId),
          toStr(r.paperSize, "us_letter"),
          toStr(r.fontFamily, "courier_prime"),
          toInt(r.fontSizePt, 12),
          toFloat(r.lineHeight, 1.0),
          toStr(r.marginsJson, "{}"),
          toStr(r.sceneNumberingRule, "auto_numeric"),
          toStr(r.headingStyleRule, "uppercase"),
          toStr(r.vietnameseFormatConfigJson, "{}"),
          toFloat(r.minutesPerPageEstimate, 1.0),
          toStr(r.customElementsJson, "[]"),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 5. StoryBible -> story_bibles
      const insertStoryBible = targetDb.prepare(`
        INSERT OR IGNORE INTO story_bibles (
          id, project_id, world_overview, spatial_setting, temporal_setting,
          history, world_rules, culture, society, politics, science_tech,
          special_laws, main_theme, sub_themes, message, ideological_conflict,
          story_rules, power_limits, supernatural_laws, special_conditions,
          non_negotiable_canon, custom_sections_json, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("storyBibles", readLegacyTable(legacyDb, "StoryBible"), (r) =>
        insertStoryBible.run(
          toStr(r.id),
          toStr(r.projectId),
          toStr(r.worldOverview),
          toStr(r.spatialSetting),
          toStr(r.temporalSetting),
          toStr(r.history),
          toStr(r.worldRules),
          toStr(r.culture),
          toStr(r.society),
          toStr(r.politics),
          toStr(r.scienceTech),
          toStr(r.specialLaws),
          toStr(r.mainTheme),
          toStr(r.subThemes),
          toStr(r.message),
          toStr(r.ideologicalConflict),
          toStr(r.storyRules),
          toStr(r.powerLimits),
          toStr(r.supernaturalLaws),
          toStr(r.specialConditions),
          toStr(r.nonNegotiableCanon),
          toStr(r.customSectionsJson, "[]"),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 6. StoryElement -> story_elements
      const insertStoryElement = targetDb.prepare(`
        INSERT OR IGNORE INTO story_elements (
          id, story_bible_id, project_id, category, title, summary, content,
          metadata_json, sort_order, deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("storyElements", readLegacyTable(legacyDb, "StoryElement"), (r) =>
        insertStoryElement.run(
          toStr(r.id),
          toStr(r.storyBibleId),
          toStr(r.projectId),
          toStr(r.category, "worldbuilding"),
          toStr(r.title),
          toStr(r.summary),
          toStr(r.content),
          toStr(r.metadataJson, "{}"),
          toInt(r.sortOrder, 0),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 7. Idea -> ideas
      const insertIdea = targetDb.prepare(`
        INSERT OR IGNORE INTO ideas (
          id, workspace_id, project_id, title, core_concept, inspiration,
          genre, theme, notes, reference_attachment_id, is_favorite, category,
          converted_project_id, deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("ideas", readLegacyTable(legacyDb, "Idea"), (r) =>
        insertIdea.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toOptStr(r.projectId),
          toStr(r.title),
          toStr(r.coreConcept),
          toStr(r.inspiration),
          toStr(r.genre),
          toStr(r.theme),
          toStr(r.notes),
          toOptStr(r.referenceAttachmentId),
          toBoolInt(r.isFavorite, 0),
          toStr(r.category, "general"),
          toOptStr(r.convertedProjectId),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 8. Character -> characters
      const insertCharacter = targetDb.prepare(`
        INSERT OR IGNORE INTO characters (
          id, workspace_id, project_id, name, nickname, age, gender, occupation,
          role, species, first_appearance, physical_profile_json,
          psychological_profile_json, development_profile_json,
          avatar_attachment_id, is_universe_shared, universe_tag,
          deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("characters", readLegacyTable(legacyDb, "Character"), (r) =>
        insertCharacter.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toOptStr(r.projectId),
          toStr(r.name),
          toStr(r.nickname),
          toStr(r.age),
          toStr(r.gender),
          toStr(r.occupation),
          toStr(r.role, "supporting"),
          toStr(r.species),
          toStr(r.firstAppearance),
          toStr(r.physicalProfileJson, "{}"),
          toStr(r.psychologicalProfileJson, "{}"),
          toStr(r.developmentProfileJson, "{}"),
          toOptStr(r.avatarAttachmentId),
          toBoolInt(r.isUniverseShared, 0),
          toStr(r.universeTag),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 9. ProjectCharacter -> project_characters
      const insertProjChar = targetDb.prepare(`
        INSERT OR IGNORE INTO project_characters (
          id, project_id, character_id, role_in_project, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      track("projectCharacters", readLegacyTable(legacyDb, "ProjectCharacter"), (r) =>
        insertProjChar.run(
          toStr(r.id),
          toStr(r.projectId),
          toStr(r.characterId),
          toStr(r.roleInProject),
          toStr(r.notes),
          toIsoRequired(r.createdAt, now)
        ).changes
      );

      // 10. CharacterRelationship -> character_relationships
      const insertCharRel = targetDb.prepare(`
        INSERT OR IGNORE INTO character_relationships (
          id, project_id, source_character_id, target_character_id,
          relationship_type, custom_label, description, is_bidirectional,
          created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track(
        "characterRelationships",
        readLegacyTable(legacyDb, "CharacterRelationship"),
        (r) =>
          insertCharRel.run(
            toStr(r.id),
            toStr(r.projectId),
            toStr(r.sourceCharacterId),
            toStr(r.targetCharacterId),
            toStr(r.relationshipType, "custom"),
            toStr(r.customLabel),
            toStr(r.description),
            toBoolInt(r.isBidirectional, 1),
            toIsoRequired(r.createdAt, now),
            toIsoRequired(r.updatedAt, now)
          ).changes
      );

      // 11. Season -> seasons
      const insertSeason = targetDb.prepare(`
        INSERT OR IGNORE INTO seasons (
          id, project_id, season_number, title, logline, synopsis, season_arc,
          notes, sort_order, deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("seasons", readLegacyTable(legacyDb, "Season"), (r) =>
        insertSeason.run(
          toStr(r.id),
          toStr(r.projectId),
          toInt(r.seasonNumber, 1),
          toStr(r.title),
          toStr(r.logline),
          toStr(r.synopsis),
          toStr(r.seasonArc),
          toStr(r.notes),
          toInt(r.sortOrder, 0),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 12. Episode -> episodes
      const insertEpisode = targetDb.prepare(`
        INSERT OR IGNORE INTO episodes (
          id, project_id, season_id, episode_number, title, logline, synopsis,
          main_conflict, character_focus_json, story_arc, status, notes,
          sort_order, deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("episodes", readLegacyTable(legacyDb, "Episode"), (r) =>
        insertEpisode.run(
          toStr(r.id),
          toStr(r.projectId),
          toStr(r.seasonId),
          toInt(r.episodeNumber, 1),
          toStr(r.title),
          toStr(r.logline),
          toStr(r.synopsis),
          toStr(r.mainConflict),
          toStr(r.characterFocusJson, "[]"),
          toStr(r.storyArc),
          toStr(r.status, "idea"),
          toStr(r.notes),
          toInt(r.sortOrder, 0),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 13. Screenplay -> screenplays
      const insertScreenplay = targetDb.prepare(`
        INSERT OR IGNORE INTO screenplays (
          id, project_id, episode_id, title, format_standard, current_version_id,
          page_count, word_count, scene_count, estimated_runtime_min,
          deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("screenplays", readLegacyTable(legacyDb, "Screenplay"), (r) =>
        insertScreenplay.run(
          toStr(r.id),
          toStr(r.projectId),
          toOptStr(r.episodeId),
          toStr(r.title),
          toStr(r.formatStandard, "international"),
          toOptStr(r.currentVersionId),
          toInt(r.pageCount, 0),
          toInt(r.wordCount, 0),
          toInt(r.sceneCount, 0),
          toFloat(r.estimatedRuntimeMin, 0),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 14. ScreenplayVersion -> screenplay_versions
      const insertScreenplayVersion = targetDb.prepare(`
        INSERT OR IGNORE INTO screenplay_versions (
          id, screenplay_id, version_number, label, revision_color, notes,
          is_current, snapshot_json, created_at
        ) VALUES (?, ?, ?, ?, 'white', ?, ?, ?, ?)
      `);
      track(
        "screenplayVersions",
        readLegacyTable(legacyDb, "ScreenplayVersion"),
        (r) =>
          insertScreenplayVersion.run(
            toStr(r.id),
            toStr(r.screenplayId),
            toInt(r.versionNumber, 1),
            toStr(r.label, "Draft 1"),
            toStr(r.notes),
            toBoolInt(r.isCurrent, 1),
            toStr(r.snapshotJson, "[]"),
            toIsoRequired(r.createdAt, now)
          ).changes
      );

      // 15. Scene -> scenes
      const insertScene = targetDb.prepare(`
        INSERT OR IGNORE INTO scenes (
          id, screenplay_id, scene_number, heading, int_ext, location,
          time_of_day, synopsis, notes, act_label, sort_order,
          deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("scenes", readLegacyTable(legacyDb, "Scene"), (r) =>
        insertScene.run(
          toStr(r.id),
          toStr(r.screenplayId),
          toStr(r.sceneNumber, "1"),
          toStr(r.heading),
          toStr(r.intExt),
          toStr(r.location),
          toStr(r.timeOfDay),
          toStr(r.synopsis),
          toStr(r.notes),
          toStr(r.actLabel),
          toInt(r.sortOrder, 0),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 16. SceneCharacter -> scene_characters
      const insertSceneChar = targetDb.prepare(`
        INSERT OR IGNORE INTO scene_characters (
          id, scene_id, character_id, created_at
        ) VALUES (?, ?, ?, ?)
      `);
      track("sceneCharacters", readLegacyTable(legacyDb, "SceneCharacter"), (r) =>
        insertSceneChar.run(
          toStr(r.id),
          toStr(r.sceneId),
          toStr(r.characterId),
          toIsoRequired(r.createdAt, now)
        ).changes
      );

      // 17. ScriptElement -> script_elements
      const insertScriptEl = targetDb.prepare(`
        INSERT OR IGNORE INTO script_elements (
          id, screenplay_id, scene_id, type, content, sort_order,
          formatting_attrs_json, dual_dialogue_group_id, dual_dialogue_side,
          revision_color, revision_marked, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'white', 0, ?, ?)
      `);
      track("scriptElements", readLegacyTable(legacyDb, "ScriptElement"), (r) =>
        insertScriptEl.run(
          toStr(r.id),
          toStr(r.screenplayId),
          toOptStr(r.sceneId),
          toStr(r.type, "action"),
          toStr(r.content),
          toInt(r.sortOrder, 0),
          toStr(r.formattingAttrsJson, "{}"),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 18. StoryStructure -> story_structures
      const insertStoryStruct = targetDb.prepare(`
        INSERT OR IGNORE INTO story_structures (
          id, project_id, episode_id, template_type, name, description,
          sections_json, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("storyStructures", readLegacyTable(legacyDb, "StoryStructure"), (r) =>
        insertStoryStruct.run(
          toStr(r.id),
          toStr(r.projectId),
          toOptStr(r.episodeId),
          toStr(r.templateType, "three_act"),
          toStr(r.name),
          toStr(r.description),
          toStr(r.sectionsJson, "[]"),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 19. StoryBeat -> story_beats
      const insertStoryBeat = targetDb.prepare(`
        INSERT OR IGNORE INTO story_beats (
          id, project_id, story_structure_id, story_arc_id, episode_id, scene_id,
          section_key, title, description, story_function, conflict,
          emotional_change, character_ids_json, sort_order,
          created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("storyBeats", readLegacyTable(legacyDb, "StoryBeat"), (r) =>
        insertStoryBeat.run(
          toStr(r.id),
          toStr(r.projectId),
          toOptStr(r.storyStructureId),
          toOptStr(r.episodeId),
          toOptStr(r.sceneId),
          toStr(r.sectionKey),
          toStr(r.title),
          toStr(r.description),
          toStr(r.storyFunction),
          toStr(r.conflict),
          toStr(r.emotionalChange),
          toStr(r.characterIdsJson, "[]"),
          toInt(r.sortOrder, 0),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 20. TimelineEvent -> timeline_events
      const insertTimeline = targetDb.prepare(`
        INSERT OR IGNORE INTO timeline_events (
          id, project_id, episode_id, scene_id, title, description,
          story_date_label, chronology_order, narrative_order, location,
          character_ids_json, storyline_track, notes,
          created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("timelineEvents", readLegacyTable(legacyDb, "TimelineEvent"), (r) =>
        insertTimeline.run(
          toStr(r.id),
          toStr(r.projectId),
          toOptStr(r.episodeId),
          toOptStr(r.sceneId),
          toStr(r.title),
          toStr(r.description),
          toStr(r.storyDateLabel),
          toInt(r.chronologyOrder, 0),
          toInt(r.narrativeOrder, 0),
          toStr(r.location),
          toStr(r.characterIdsJson, "[]"),
          toStr(r.storylineTrack, "main"),
          toStr(r.notes),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 21. Document -> documents
      const insertDocument = targetDb.prepare(`
        INSERT OR IGNORE INTO documents (
          id, workspace_id, project_id, episode_id, character_id, scene_id,
          doc_type, title, content, format_meta_json, current_revision,
          is_archived, archived_at, deleted_at, last_opened_at,
          created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("documents", readLegacyTable(legacyDb, "Document"), (r) =>
        insertDocument.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toOptStr(r.projectId),
          toOptStr(r.episodeId),
          toOptStr(r.characterId),
          toOptStr(r.sceneId),
          toStr(r.docType, "custom"),
          toStr(r.title),
          toStr(r.content),
          toStr(r.formatMetaJson, "{}"),
          toInt(r.currentRevision, 1),
          toBoolInt(r.isArchived, 0),
          toIsoNullable(r.archivedAt),
          toIsoNullable(r.deletedAt),
          toIsoNullable(r.lastOpenedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 22. DocumentVersion -> document_versions
      const insertDocVersion = targetDb.prepare(`
        INSERT OR IGNORE INTO document_versions (
          id, document_id, version_number, label, content, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      track("documentVersions", readLegacyTable(legacyDb, "DocumentVersion"), (r) =>
        insertDocVersion.run(
          toStr(r.id),
          toStr(r.documentId),
          toInt(r.versionNumber, 1),
          toStr(r.label),
          toStr(r.content),
          toIsoRequired(r.createdAt, now)
        ).changes
      );

      // 23. Note -> notes
      const insertNote = targetDb.prepare(`
        INSERT OR IGNORE INTO notes (
          id, workspace_id, project_id, episode_id, character_id, scene_id,
          story_element_id, title, content, chapter_or_act, source_url,
          source_citation, category, deleted_at, created_at, updated_at, revision_clock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);
      track("notes", readLegacyTable(legacyDb, "Note"), (r) =>
        insertNote.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toOptStr(r.projectId),
          toOptStr(r.episodeId),
          toOptStr(r.characterId),
          toOptStr(r.sceneId),
          toOptStr(r.storyElementId),
          toStr(r.title),
          toStr(r.content),
          toStr(r.chapterOrAct),
          toStr(r.sourceUrl),
          toStr(r.sourceCitation),
          toStr(r.category, "general"),
          toIsoNullable(r.deletedAt),
          toIsoRequired(r.createdAt, now),
          toIsoRequired(r.updatedAt, now)
        ).changes
      );

      // 24. Attachment -> attachments (+ copy physical file safely into vault assets)
      const insertAttachment = targetDb.prepare(`
        INSERT OR IGNORE INTO attachments (
          id, workspace_id, project_id, document_id, note_id, idea_id,
          character_id, file_name, mime_type, file_size, storage_path,
          sha256, alt_text, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      track("attachments", readLegacyTable(legacyDb, "Attachment"), (r) => {
        const relPath = toStr(r.storagePath).replace(/\\/g, "/");
        let sha256 = "";

        if (relPath && fs.existsSync(inferredStorageDir)) {
          const srcPath = path.resolve(inferredStorageDir, relPath);
          if (
            srcPath.startsWith(inferredStorageDir + path.sep) &&
            fs.existsSync(srcPath)
          ) {
            const buf = fs.readFileSync(srcPath);
            sha256 = crypto.createHash("sha256").update(buf).digest("hex");
            const destPath = resolveSafeAssetPath(
              targetCtx.paths.assetsDir,
              relPath
            );
            fs.mkdirSync(path.dirname(destPath), { recursive: true });
            fs.writeFileSync(destPath, buf);
            copiedAssets += 1;
          } else {
            missingAssets += 1;
          }
        }

        return insertAttachment.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toOptStr(r.projectId),
          toOptStr(r.documentId),
          toOptStr(r.noteId),
          toOptStr(r.ideaId),
          toOptStr(r.characterId),
          toStr(r.fileName),
          toStr(r.mimeType),
          toInt(r.fileSize, 0),
          relPath,
          sha256,
          toStr(r.altText),
          toIsoRequired(r.createdAt, now)
        ).changes;
      });

      // 25. Tag -> tags
      const insertTag = targetDb.prepare(`
        INSERT OR IGNORE INTO tags (
          id, workspace_id, name, color, created_at
        ) VALUES (?, ?, ?, ?, ?)
      `);
      track("tags", readLegacyTable(legacyDb, "Tag"), (r) =>
        insertTag.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toStr(r.name),
          toStr(r.color, "#52525B"),
          toIsoRequired(r.createdAt, now)
        ).changes
      );

      // 26. TagRelation -> tag_relations
      const insertTagRel = targetDb.prepare(`
        INSERT OR IGNORE INTO tag_relations (
          id, tag_id, entity_type, entity_id, created_at
        ) VALUES (?, ?, ?, ?, ?)
      `);
      track("tagRelations", readLegacyTable(legacyDb, "TagRelation"), (r) =>
        insertTagRel.run(
          toStr(r.id),
          toStr(r.tagId),
          toStr(r.entityType),
          toStr(r.entityId),
          toIsoRequired(r.createdAt, now)
        ).changes
      );

      // 27. ExportJob -> export_jobs
      const insertExportJob = targetDb.prepare(`
        INSERT OR IGNORE INTO export_jobs (
          id, workspace_id, project_id, screenplay_id, format, scope, status,
          file_path, file_name, error_message, created_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      track("exportJobs", readLegacyTable(legacyDb, "ExportJob"), (r) =>
        insertExportJob.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toOptStr(r.projectId),
          toOptStr(r.screenplayId),
          toStr(r.format),
          toStr(r.scope, "screenplay"),
          toStr(r.status, "pending"),
          toStr(r.filePath),
          toStr(r.fileName),
          toStr(r.errorMessage),
          toIsoRequired(r.createdAt, now),
          toIsoNullable(r.completedAt)
        ).changes
      );

      // 28. ImportJob -> import_jobs
      const insertImportJob = targetDb.prepare(`
        INSERT OR IGNORE INTO import_jobs (
          id, workspace_id, project_id, screenplay_id, format, original_file_name,
          status, parsed_summary_json, error_message, created_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      track("importJobs", readLegacyTable(legacyDb, "ImportJob"), (r) =>
        insertImportJob.run(
          toStr(r.id),
          toStr(r.workspaceId),
          toOptStr(r.projectId),
          toOptStr(r.screenplayId),
          toStr(r.format),
          toStr(r.originalFileName),
          toStr(r.status, "pending"),
          toStr(r.parsedSummaryJson, "{}"),
          toStr(r.errorMessage),
          toIsoRequired(r.createdAt, now),
          toIsoNullable(r.completedAt)
        ).changes
      );
    });

    runImportTx();

    const totalImported = Object.values(importedCounts).reduce(
      (sum, count) => sum + count,
      0
    );
    const integrity = verifyDatabaseIntegrity(targetDb);

    return {
      legacyDbPath,
      importedCounts,
      totalImported,
      copiedAssets,
      missingAssets,
      integrityOk: integrity.ok,
    };
  } finally {
    legacyDb.close();
  }
}
