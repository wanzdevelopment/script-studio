import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// 1. users
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull().default(""),
  displayName: text("display_name").notNull(),
  uiLanguage: text("ui_language").notNull().default("vi"),
  defaultWritingLanguage: text("default_writing_language").notNull().default("vi"),
  defaultScriptFormat: text("default_script_format").notNull().default("international"),
  defaultPaperSize: text("default_paper_size").notNull().default("us_letter"),
  defaultFont: text("default_font").notNull().default("courier_prime"),
  theme: text("theme").notNull().default("light"),
  autosaveIntervalSec: integer("autosave_interval_sec").notNull().default(5),
  editorPrefsJson: text("editor_prefs_json").notNull().default("{}"),
  shortcutsJson: text("shortcuts_json").notNull().default("{}"),
  exportPrefsJson: text("export_prefs_json").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

// 2. workspaces
export const workspaces = sqliteTable(
  "workspaces",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
    deviceId: text("device_id").notNull().default(""),
  },
  (t) => [index("idx_workspaces_user_id").on(t.userId)]
);

// 3. projects
export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    projectType: text("project_type").notNull().default("feature_film"),
    genre: text("genre").notNull().default(""),
    writingLanguage: text("writing_language").notNull().default("vi"),
    targetMarket: text("target_market").notNull().default(""),
    scriptFormat: text("script_format").notNull().default("international"),
    shortDescription: text("short_description").notNull().default(""),
    logline: text("logline").notNull().default(""),
    status: text("status").notNull().default("idea"),
    coverImageAttachmentId: text("cover_image_attachment_id"),
    structureType: text("structure_type").notNull().default("three_act"),
    customStructureJson: text("custom_structure_json").notNull().default("{}"),
    isArchived: integer("is_archived", { mode: "boolean" }).notNull().default(false),
    archivedAt: text("archived_at"),
    deletedAt: text("deleted_at"),
    lastOpenedAt: text("last_opened_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
    deviceId: text("device_id").notNull().default(""),
  },
  (t) => [
    index("idx_projects_ws_del_arch").on(t.workspaceId, t.deletedAt, t.isArchived),
    index("idx_projects_ws_updated").on(t.workspaceId, t.updatedAt),
    index("idx_projects_ws_status").on(t.workspaceId, t.status),
  ]
);

// 4. project_settings
export const projectSettings = sqliteTable("project_settings", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  paperSize: text("paper_size").notNull().default("us_letter"),
  fontFamily: text("font_family").notNull().default("courier_prime"),
  fontSizePt: integer("font_size_pt").notNull().default(12),
  lineHeight: real("line_height").notNull().default(1.0),
  marginsJson: text("margins_json").notNull().default("{}"),
  sceneNumberingRule: text("scene_numbering_rule").notNull().default("auto_numeric"),
  headingStyleRule: text("heading_style_rule").notNull().default("uppercase"),
  vietnameseFormatConfigJson: text("vietnamese_format_config_json")
    .notNull()
    .default("{}"),
  minutesPerPageEstimate: real("minutes_per_page_estimate").notNull().default(1.0),
  customElementsJson: text("custom_elements_json").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  revisionClock: integer("revision_clock").notNull().default(1),
});

// 5. ideas
export const ideas = sqliteTable(
  "ideas",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    coreConcept: text("core_concept").notNull().default(""),
    inspiration: text("inspiration").notNull().default(""),
    genre: text("genre").notNull().default(""),
    theme: text("theme").notNull().default(""),
    notes: text("notes").notNull().default(""),
    referenceAttachmentId: text("reference_attachment_id"),
    isFavorite: integer("is_favorite", { mode: "boolean" }).notNull().default(false),
    category: text("category").notNull().default("general"),
    convertedProjectId: text("converted_project_id"),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_ideas_ws_deleted").on(t.workspaceId, t.deletedAt),
    index("idx_ideas_project_id").on(t.projectId),
  ]
);

// 6. story_bibles
export const storyBibles = sqliteTable("story_bibles", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  worldOverview: text("world_overview").notNull().default(""),
  spatialSetting: text("spatial_setting").notNull().default(""),
  temporalSetting: text("temporal_setting").notNull().default(""),
  history: text("history").notNull().default(""),
  worldRules: text("world_rules").notNull().default(""),
  culture: text("culture").notNull().default(""),
  society: text("society").notNull().default(""),
  politics: text("politics").notNull().default(""),
  scienceTech: text("science_tech").notNull().default(""),
  specialLaws: text("special_laws").notNull().default(""),
  mainTheme: text("main_theme").notNull().default(""),
  subThemes: text("sub_themes").notNull().default(""),
  message: text("message").notNull().default(""),
  ideologicalConflict: text("ideological_conflict").notNull().default(""),
  storyRules: text("story_rules").notNull().default(""),
  powerLimits: text("power_limits").notNull().default(""),
  supernaturalLaws: text("supernatural_laws").notNull().default(""),
  specialConditions: text("special_conditions").notNull().default(""),
  nonNegotiableCanon: text("non_negotiable_canon").notNull().default(""),
  customSectionsJson: text("custom_sections_json").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  revisionClock: integer("revision_clock").notNull().default(1),
});

// 7. story_elements
export const storyElements = sqliteTable(
  "story_elements",
  {
    id: text("id").primaryKey(),
    storyBibleId: text("story_bible_id")
      .notNull()
      .references(() => storyBibles.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    category: text("category").notNull().default("worldbuilding"),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    content: text("content").notNull().default(""),
    metadataJson: text("metadata_json").notNull().default("{}"),
    sortOrder: integer("sort_order").notNull().default(0),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_story_elements_proj_cat_del").on(
      t.projectId,
      t.category,
      t.deletedAt
    ),
  ]
);

// 8. characters
export const characters = sqliteTable(
  "characters",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    nickname: text("nickname").notNull().default(""),
    age: text("age").notNull().default(""),
    gender: text("gender").notNull().default(""),
    occupation: text("occupation").notNull().default(""),
    role: text("role").notNull().default("supporting"),
    species: text("species").notNull().default(""),
    firstAppearance: text("first_appearance").notNull().default(""),
    physicalProfileJson: text("physical_profile_json").notNull().default("{}"),
    psychologicalProfileJson: text("psychological_profile_json")
      .notNull()
      .default("{}"),
    developmentProfileJson: text("development_profile_json").notNull().default("{}"),
    avatarAttachmentId: text("avatar_attachment_id"),
    isUniverseShared: integer("is_universe_shared", { mode: "boolean" })
      .notNull()
      .default(false),
    universeTag: text("universe_tag").notNull().default(""),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_characters_ws_deleted").on(t.workspaceId, t.deletedAt),
    index("idx_characters_proj_deleted").on(t.projectId, t.deletedAt),
  ]
);

// 9. project_characters
export const projectCharacters = sqliteTable(
  "project_characters",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    characterId: text("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    roleInProject: text("role_in_project").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("uq_project_characters_proj_char").on(t.projectId, t.characterId),
  ]
);

// 10. character_relationships
export const characterRelationships = sqliteTable(
  "character_relationships",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sourceCharacterId: text("source_character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    targetCharacterId: text("target_character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    relationshipType: text("relationship_type").notNull().default("custom"),
    customLabel: text("custom_label").notNull().default(""),
    description: text("description").notNull().default(""),
    isBidirectional: integer("is_bidirectional", { mode: "boolean" })
      .notNull()
      .default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [index("idx_char_rel_project_id").on(t.projectId)]
);

// 11. seasons
export const seasons = sqliteTable(
  "seasons",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    seasonNumber: integer("season_number").notNull().default(1),
    title: text("title").notNull(),
    logline: text("logline").notNull().default(""),
    synopsis: text("synopsis").notNull().default(""),
    seasonArc: text("season_arc").notNull().default(""),
    notes: text("notes").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [index("idx_seasons_proj_del_sort").on(t.projectId, t.deletedAt, t.sortOrder)]
);

// 12. episodes
export const episodes = sqliteTable(
  "episodes",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    seasonId: text("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "cascade" }),
    episodeNumber: integer("episode_number").notNull().default(1),
    title: text("title").notNull(),
    logline: text("logline").notNull().default(""),
    synopsis: text("synopsis").notNull().default(""),
    mainConflict: text("main_conflict").notNull().default(""),
    characterFocusJson: text("character_focus_json").notNull().default("[]"),
    storyArc: text("story_arc").notNull().default(""),
    status: text("status").notNull().default("idea"),
    notes: text("notes").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_episodes_season_del_sort").on(t.seasonId, t.deletedAt, t.sortOrder),
    index("idx_episodes_proj_del").on(t.projectId, t.deletedAt),
  ]
);

// 13. story_arcs
export const storyArcs = sqliteTable(
  "story_arcs",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    seasonId: text("season_id").references(() => seasons.id, {
      onDelete: "set null",
    }),
    characterId: text("character_id").references(() => characters.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    arcType: text("arc_type").notNull().default("main"),
    summary: text("summary").notNull().default(""),
    startingState: text("starting_state").notNull().default(""),
    turningPoint: text("turning_point").notNull().default(""),
    endingState: text("ending_state").notNull().default(""),
    status: text("status").notNull().default("planned"),
    sortOrder: integer("sort_order").notNull().default(0),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_story_arcs_proj_sort").on(t.projectId, t.deletedAt, t.sortOrder),
  ]
);

// 14. story_structures
export const storyStructures = sqliteTable(
  "story_structures",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    episodeId: text("episode_id").references(() => episodes.id, {
      onDelete: "set null",
    }),
    templateType: text("template_type").notNull().default("three_act"),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    sectionsJson: text("sections_json").notNull().default("[]"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_story_structures_proj").on(t.projectId),
    index("idx_story_structures_ep").on(t.episodeId),
  ]
);

// 15. screenplays
export const screenplays = sqliteTable(
  "screenplays",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    episodeId: text("episode_id").references(() => episodes.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    formatStandard: text("format_standard").notNull().default("international"),
    currentVersionId: text("current_version_id"),
    pageCount: integer("page_count").notNull().default(0),
    wordCount: integer("word_count").notNull().default(0),
    sceneCount: integer("scene_count").notNull().default(0),
    estimatedRuntimeMin: real("estimated_runtime_min").notNull().default(0),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_screenplays_proj_del").on(t.projectId, t.deletedAt),
    index("idx_screenplays_ep").on(t.episodeId),
  ]
);

// 16. screenplay_versions
export const screenplayVersions = sqliteTable(
  "screenplay_versions",
  {
    id: text("id").primaryKey(),
    screenplayId: text("screenplay_id")
      .notNull()
      .references(() => screenplays.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull().default(1),
    label: text("label").notNull().default("Draft 1"),
    revisionColor: text("revision_color").notNull().default("white"),
    notes: text("notes").notNull().default(""),
    isCurrent: integer("is_current", { mode: "boolean" }).notNull().default(true),
    snapshotJson: text("snapshot_json").notNull().default("[]"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("idx_screenplay_versions_sp_num").on(t.screenplayId, t.versionNumber)]
);

// 17. scenes
export const scenes = sqliteTable(
  "scenes",
  {
    id: text("id").primaryKey(),
    screenplayId: text("screenplay_id")
      .notNull()
      .references(() => screenplays.id, { onDelete: "cascade" }),
    sceneNumber: text("scene_number").notNull().default("1"),
    heading: text("heading").notNull().default(""),
    intExt: text("int_ext").notNull().default(""),
    location: text("location").notNull().default(""),
    timeOfDay: text("time_of_day").notNull().default(""),
    synopsis: text("synopsis").notNull().default(""),
    notes: text("notes").notNull().default(""),
    actLabel: text("act_label").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_scenes_sp_del_sort").on(t.screenplayId, t.deletedAt, t.sortOrder),
  ]
);

// 18. scene_characters
export const sceneCharacters = sqliteTable(
  "scene_characters",
  {
    id: text("id").primaryKey(),
    sceneId: text("scene_id")
      .notNull()
      .references(() => scenes.id, { onDelete: "cascade" }),
    characterId: text("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("uq_scene_characters_scene_char").on(t.sceneId, t.characterId),
  ]
);

// 19. script_elements
export const scriptElements = sqliteTable(
  "script_elements",
  {
    id: text("id").primaryKey(),
    screenplayId: text("screenplay_id")
      .notNull()
      .references(() => screenplays.id, { onDelete: "cascade" }),
    sceneId: text("scene_id").references(() => scenes.id, {
      onDelete: "set null",
    }),
    type: text("type").notNull().default("action"),
    content: text("content").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    formattingAttrsJson: text("formatting_attrs_json").notNull().default("{}"),
    dualDialogueGroupId: text("dual_dialogue_group_id"),
    dualDialogueSide: text("dual_dialogue_side"),
    revisionColor: text("revision_color").notNull().default("white"),
    revisionMarked: integer("revision_marked", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("idx_script_elements_sp_sort").on(t.screenplayId, t.sortOrder),
    index("idx_script_elements_scene").on(t.sceneId),
  ]
);

// 20. story_beats
export const storyBeats = sqliteTable(
  "story_beats",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    storyStructureId: text("story_structure_id").references(
      () => storyStructures.id,
      { onDelete: "set null" }
    ),
    storyArcId: text("story_arc_id").references(() => storyArcs.id, {
      onDelete: "set null",
    }),
    episodeId: text("episode_id").references(() => episodes.id, {
      onDelete: "set null",
    }),
    sceneId: text("scene_id").references(() => scenes.id, {
      onDelete: "set null",
    }),
    sectionKey: text("section_key").notNull().default(""),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    storyFunction: text("story_function").notNull().default(""),
    conflict: text("conflict").notNull().default(""),
    emotionalChange: text("emotional_change").notNull().default(""),
    characterIdsJson: text("character_ids_json").notNull().default("[]"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_story_beats_proj_sort").on(t.projectId, t.sortOrder),
    index("idx_story_beats_struct").on(t.storyStructureId),
    index("idx_story_beats_scene").on(t.sceneId),
  ]
);

// 21. timeline_events
export const timelineEvents = sqliteTable(
  "timeline_events",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    episodeId: text("episode_id").references(() => episodes.id, {
      onDelete: "set null",
    }),
    sceneId: text("scene_id").references(() => scenes.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    storyDateLabel: text("story_date_label").notNull().default(""),
    chronologyOrder: integer("chronology_order").notNull().default(0),
    narrativeOrder: integer("narrative_order").notNull().default(0),
    location: text("location").notNull().default(""),
    characterIdsJson: text("character_ids_json").notNull().default("[]"),
    storylineTrack: text("storyline_track").notNull().default("main"),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_timeline_chronology").on(t.projectId, t.chronologyOrder),
    index("idx_timeline_narrative").on(t.projectId, t.narrativeOrder),
  ]
);

// 22. continuity_entries
export const continuityEntries = sqliteTable(
  "continuity_entries",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    seasonId: text("season_id").references(() => seasons.id, {
      onDelete: "set null",
    }),
    episodeId: text("episode_id").references(() => episodes.id, {
      onDelete: "set null",
    }),
    sceneId: text("scene_id").references(() => scenes.id, {
      onDelete: "set null",
    }),
    characterId: text("character_id").references(() => characters.id, {
      onDelete: "set null",
    }),
    category: text("category").notNull().default("prop"),
    title: text("title").notNull(),
    details: text("details").notNull().default(""),
    status: text("status").notNull().default("open"),
    severity: text("severity").notNull().default("medium"),
    resolvedAt: text("resolved_at"),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_continuity_proj_status").on(t.projectId, t.deletedAt, t.status),
    index("idx_continuity_scene").on(t.sceneId),
  ]
);

// 23. documents
export const documents = sqliteTable(
  "documents",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    episodeId: text("episode_id").references(() => episodes.id, {
      onDelete: "set null",
    }),
    characterId: text("character_id").references(() => characters.id, {
      onDelete: "set null",
    }),
    sceneId: text("scene_id").references(() => scenes.id, {
      onDelete: "set null",
    }),
    docType: text("doc_type").notNull().default("custom"),
    title: text("title").notNull(),
    content: text("content").notNull().default(""),
    formatMetaJson: text("format_meta_json").notNull().default("{}"),
    currentRevision: integer("current_revision").notNull().default(1),
    isArchived: integer("is_archived", { mode: "boolean" }).notNull().default(false),
    archivedAt: text("archived_at"),
    deletedAt: text("deleted_at"),
    lastOpenedAt: text("last_opened_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_documents_ws_del_arch").on(
      t.workspaceId,
      t.deletedAt,
      t.isArchived
    ),
    index("idx_documents_proj_del").on(t.projectId, t.deletedAt),
    index("idx_documents_ws_updated").on(t.workspaceId, t.updatedAt),
  ]
);

// 24. document_versions
export const documentVersions = sqliteTable(
  "document_versions",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull().default(1),
    label: text("label").notNull().default(""),
    content: text("content").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("idx_doc_versions_doc_num").on(t.documentId, t.versionNumber)]
);

// 25. notes
export const notes = sqliteTable(
  "notes",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    episodeId: text("episode_id").references(() => episodes.id, {
      onDelete: "set null",
    }),
    characterId: text("character_id").references(() => characters.id, {
      onDelete: "set null",
    }),
    sceneId: text("scene_id").references(() => scenes.id, {
      onDelete: "set null",
    }),
    storyElementId: text("story_element_id").references(() => storyElements.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    content: text("content").notNull().default(""),
    chapterOrAct: text("chapter_or_act").notNull().default(""),
    sourceUrl: text("source_url").notNull().default(""),
    sourceCitation: text("source_citation").notNull().default(""),
    category: text("category").notNull().default("general"),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    revisionClock: integer("revision_clock").notNull().default(1),
  },
  (t) => [
    index("idx_notes_ws_del").on(t.workspaceId, t.deletedAt),
    index("idx_notes_proj_del").on(t.projectId, t.deletedAt),
  ]
);

// 26. attachments
export const attachments = sqliteTable(
  "attachments",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    documentId: text("document_id").references(() => documents.id, {
      onDelete: "set null",
    }),
    noteId: text("note_id").references(() => notes.id, {
      onDelete: "set null",
    }),
    ideaId: text("idea_id").references(() => ideas.id, {
      onDelete: "set null",
    }),
    characterId: text("character_id").references(() => characters.id, {
      onDelete: "set null",
    }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSize: integer("file_size").notNull(),
    storagePath: text("storage_path").notNull(),
    sha256: text("sha256").notNull().default(""),
    altText: text("alt_text").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("idx_attachments_ws").on(t.workspaceId),
    index("idx_attachments_proj").on(t.projectId),
    index("idx_attachments_doc").on(t.documentId),
  ]
);

// 27. tags
export const tags = sqliteTable(
  "tags",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("#52525B"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("uq_tags_ws_name").on(t.workspaceId, t.name)]
);

// 28. tag_relations
export const tagRelations = sqliteTable(
  "tag_relations",
  {
    id: text("id").primaryKey(),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("uq_tag_relations_unique").on(t.tagId, t.entityType, t.entityId),
    index("idx_tag_relations_entity").on(t.entityType, t.entityId),
  ]
);

// 29. export_jobs
export const exportJobs = sqliteTable(
  "export_jobs",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    screenplayId: text("screenplay_id").references(() => screenplays.id, {
      onDelete: "set null",
    }),
    format: text("format").notNull(),
    scope: text("scope").notNull().default("screenplay"),
    status: text("status").notNull().default("pending"),
    filePath: text("file_path").notNull().default(""),
    fileName: text("file_name").notNull().default(""),
    errorMessage: text("error_message").notNull().default(""),
    createdAt: text("created_at").notNull(),
    completedAt: text("completed_at"),
  },
  (t) => [index("idx_export_jobs_ws_created").on(t.workspaceId, t.createdAt)]
);

// 30. import_jobs
export const importJobs = sqliteTable(
  "import_jobs",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    screenplayId: text("screenplay_id").references(() => screenplays.id, {
      onDelete: "set null",
    }),
    format: text("format").notNull(),
    originalFileName: text("original_file_name").notNull(),
    status: text("status").notNull().default("pending"),
    parsedSummaryJson: text("parsed_summary_json").notNull().default("{}"),
    errorMessage: text("error_message").notNull().default(""),
    createdAt: text("created_at").notNull(),
    completedAt: text("completed_at"),
  },
  (t) => [index("idx_import_jobs_ws_created").on(t.workspaceId, t.createdAt)]
);

// 31. backup_records
export const backupRecords = sqliteTable(
  "backup_records",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    backupType: text("backup_type").notNull().default("manual"),
    filePath: text("file_path").notNull(),
    fileName: text("file_name").notNull(),
    fileSize: integer("file_size").notNull().default(0),
    sha256: text("sha256").notNull().default(""),
    integrityStatus: text("integrity_status").notNull().default("verified"),
    notes: text("notes").notNull().default(""),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("idx_backup_records_ws_created").on(t.workspaceId, t.createdAt)]
);

export const schema = {
  users,
  workspaces,
  projects,
  projectSettings,
  ideas,
  storyBibles,
  storyElements,
  characters,
  projectCharacters,
  characterRelationships,
  seasons,
  episodes,
  storyArcs,
  storyStructures,
  screenplays,
  screenplayVersions,
  scenes,
  sceneCharacters,
  scriptElements,
  storyBeats,
  timelineEvents,
  continuityEntries,
  documents,
  documentVersions,
  notes,
  attachments,
  tags,
  tagRelations,
  exportJobs,
  importJobs,
  backupRecords,
};
