-- Script Studio Desktop — Initial SQLite Schema (31 Tables)
-- Local-first · Referential Integrity · Cloud-Sync Ready

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL,
  ui_language TEXT NOT NULL DEFAULT 'vi',
  default_writing_language TEXT NOT NULL DEFAULT 'vi',
  default_script_format TEXT NOT NULL DEFAULT 'international',
  default_paper_size TEXT NOT NULL DEFAULT 'us_letter',
  default_font TEXT NOT NULL DEFAULT 'courier_prime',
  theme TEXT NOT NULL DEFAULT 'light',
  autosave_interval_sec INTEGER NOT NULL DEFAULT 5,
  editor_prefs_json TEXT NOT NULL DEFAULT '{}',
  shortcuts_json TEXT NOT NULL DEFAULT '{}',
  export_prefs_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. workspaces
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1,
  device_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_workspaces_user_id ON workspaces(user_id);

-- 3. projects
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  project_type TEXT NOT NULL DEFAULT 'feature_film',
  genre TEXT NOT NULL DEFAULT '',
  writing_language TEXT NOT NULL DEFAULT 'vi',
  target_market TEXT NOT NULL DEFAULT '',
  script_format TEXT NOT NULL DEFAULT 'international',
  short_description TEXT NOT NULL DEFAULT '',
  logline TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idea',
  cover_image_attachment_id TEXT,
  structure_type TEXT NOT NULL DEFAULT 'three_act',
  custom_structure_json TEXT NOT NULL DEFAULT '{}',
  is_archived INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  deleted_at TEXT,
  last_opened_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1,
  device_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_projects_ws_del_arch ON projects(workspace_id, deleted_at, is_archived);
CREATE INDEX IF NOT EXISTS idx_projects_ws_updated ON projects(workspace_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_projects_ws_status ON projects(workspace_id, status);

-- 4. project_settings
CREATE TABLE IF NOT EXISTS project_settings (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  paper_size TEXT NOT NULL DEFAULT 'us_letter',
  font_family TEXT NOT NULL DEFAULT 'courier_prime',
  font_size_pt INTEGER NOT NULL DEFAULT 12,
  line_height REAL NOT NULL DEFAULT 1.0,
  margins_json TEXT NOT NULL DEFAULT '{}',
  scene_numbering_rule TEXT NOT NULL DEFAULT 'auto_numeric',
  heading_style_rule TEXT NOT NULL DEFAULT 'uppercase',
  vietnamese_format_config_json TEXT NOT NULL DEFAULT '{}',
  minutes_per_page_estimate REAL NOT NULL DEFAULT 1.0,
  custom_elements_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);

-- 5. ideas
CREATE TABLE IF NOT EXISTS ideas (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  core_concept TEXT NOT NULL DEFAULT '',
  inspiration TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  reference_attachment_id TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'general',
  converted_project_id TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_ideas_ws_deleted ON ideas(workspace_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_ideas_project_id ON ideas(project_id);

-- 6. story_bibles
CREATE TABLE IF NOT EXISTS story_bibles (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
  world_overview TEXT NOT NULL DEFAULT '',
  spatial_setting TEXT NOT NULL DEFAULT '',
  temporal_setting TEXT NOT NULL DEFAULT '',
  history TEXT NOT NULL DEFAULT '',
  world_rules TEXT NOT NULL DEFAULT '',
  culture TEXT NOT NULL DEFAULT '',
  society TEXT NOT NULL DEFAULT '',
  politics TEXT NOT NULL DEFAULT '',
  science_tech TEXT NOT NULL DEFAULT '',
  special_laws TEXT NOT NULL DEFAULT '',
  main_theme TEXT NOT NULL DEFAULT '',
  sub_themes TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  ideological_conflict TEXT NOT NULL DEFAULT '',
  story_rules TEXT NOT NULL DEFAULT '',
  power_limits TEXT NOT NULL DEFAULT '',
  supernatural_laws TEXT NOT NULL DEFAULT '',
  special_conditions TEXT NOT NULL DEFAULT '',
  non_negotiable_canon TEXT NOT NULL DEFAULT '',
  custom_sections_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);

-- 7. story_elements
CREATE TABLE IF NOT EXISTS story_elements (
  id TEXT PRIMARY KEY NOT NULL,
  story_bible_id TEXT NOT NULL REFERENCES story_bibles(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'worldbuilding',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_story_elements_proj_cat_del ON story_elements(project_id, category, deleted_at);

-- 8. characters
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '',
  age TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  occupation TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'supporting',
  species TEXT NOT NULL DEFAULT '',
  first_appearance TEXT NOT NULL DEFAULT '',
  physical_profile_json TEXT NOT NULL DEFAULT '{}',
  psychological_profile_json TEXT NOT NULL DEFAULT '{}',
  development_profile_json TEXT NOT NULL DEFAULT '{}',
  avatar_attachment_id TEXT,
  is_universe_shared INTEGER NOT NULL DEFAULT 0,
  universe_tag TEXT NOT NULL DEFAULT '',
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_characters_ws_deleted ON characters(workspace_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_characters_proj_deleted ON characters(project_id, deleted_at);

-- 9. project_characters
CREATE TABLE IF NOT EXISTS project_characters (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  role_in_project TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE(project_id, character_id)
);

-- 10. character_relationships
CREATE TABLE IF NOT EXISTS character_relationships (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  target_character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL DEFAULT 'custom',
  custom_label TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  is_bidirectional INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_char_rel_project_id ON character_relationships(project_id);

-- 11. seasons
CREATE TABLE IF NOT EXISTS seasons (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  logline TEXT NOT NULL DEFAULT '',
  synopsis TEXT NOT NULL DEFAULT '',
  season_arc TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_seasons_proj_del_sort ON seasons(project_id, deleted_at, sort_order);

-- 12. episodes
CREATE TABLE IF NOT EXISTS episodes (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  season_id TEXT NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  episode_number INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  logline TEXT NOT NULL DEFAULT '',
  synopsis TEXT NOT NULL DEFAULT '',
  main_conflict TEXT NOT NULL DEFAULT '',
  character_focus_json TEXT NOT NULL DEFAULT '[]',
  story_arc TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'idea',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_episodes_season_del_sort ON episodes(season_id, deleted_at, sort_order);
CREATE INDEX IF NOT EXISTS idx_episodes_proj_del ON episodes(project_id, deleted_at);

-- 13. story_arcs (new first-class entity)
CREATE TABLE IF NOT EXISTS story_arcs (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  season_id TEXT REFERENCES seasons(id) ON DELETE SET NULL,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  arc_type TEXT NOT NULL DEFAULT 'main',
  summary TEXT NOT NULL DEFAULT '',
  starting_state TEXT NOT NULL DEFAULT '',
  turning_point TEXT NOT NULL DEFAULT '',
  ending_state TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planned',
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_story_arcs_proj_sort ON story_arcs(project_id, deleted_at, sort_order);

-- 14. story_structures
CREATE TABLE IF NOT EXISTS story_structures (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  template_type TEXT NOT NULL DEFAULT 'three_act',
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sections_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_story_structures_proj ON story_structures(project_id);
CREATE INDEX IF NOT EXISTS idx_story_structures_ep ON story_structures(episode_id);

-- 15. screenplays
CREATE TABLE IF NOT EXISTS screenplays (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  format_standard TEXT NOT NULL DEFAULT 'international',
  current_version_id TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  scene_count INTEGER NOT NULL DEFAULT 0,
  estimated_runtime_min REAL NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_screenplays_proj_del ON screenplays(project_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_screenplays_ep ON screenplays(episode_id);

-- 16. screenplay_versions
CREATE TABLE IF NOT EXISTS screenplay_versions (
  id TEXT PRIMARY KEY NOT NULL,
  screenplay_id TEXT NOT NULL REFERENCES screenplays(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL DEFAULT 'Draft 1',
  revision_color TEXT NOT NULL DEFAULT 'white',
  notes TEXT NOT NULL DEFAULT '',
  is_current INTEGER NOT NULL DEFAULT 1,
  snapshot_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_screenplay_versions_sp_num ON screenplay_versions(screenplay_id, version_number);

-- 17. scenes
CREATE TABLE IF NOT EXISTS scenes (
  id TEXT PRIMARY KEY NOT NULL,
  screenplay_id TEXT NOT NULL REFERENCES screenplays(id) ON DELETE CASCADE,
  scene_number TEXT NOT NULL DEFAULT '1',
  heading TEXT NOT NULL DEFAULT '',
  int_ext TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  time_of_day TEXT NOT NULL DEFAULT '',
  synopsis TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  act_label TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_scenes_sp_del_sort ON scenes(screenplay_id, deleted_at, sort_order);

-- 18. scene_characters
CREATE TABLE IF NOT EXISTS scene_characters (
  id TEXT PRIMARY KEY NOT NULL,
  scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE(scene_id, character_id)
);

-- 19. script_elements
CREATE TABLE IF NOT EXISTS script_elements (
  id TEXT PRIMARY KEY NOT NULL,
  screenplay_id TEXT NOT NULL REFERENCES screenplays(id) ON DELETE CASCADE,
  scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'action',
  content TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  formatting_attrs_json TEXT NOT NULL DEFAULT '{}',
  dual_dialogue_group_id TEXT,
  dual_dialogue_side TEXT,
  revision_color TEXT NOT NULL DEFAULT 'white',
  revision_marked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_script_elements_sp_sort ON script_elements(screenplay_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_script_elements_scene ON script_elements(scene_id);

-- 20. story_beats
CREATE TABLE IF NOT EXISTS story_beats (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  story_structure_id TEXT REFERENCES story_structures(id) ON DELETE SET NULL,
  story_arc_id TEXT REFERENCES story_arcs(id) ON DELETE SET NULL,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
  section_key TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  story_function TEXT NOT NULL DEFAULT '',
  conflict TEXT NOT NULL DEFAULT '',
  emotional_change TEXT NOT NULL DEFAULT '',
  character_ids_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_story_beats_proj_sort ON story_beats(project_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_story_beats_struct ON story_beats(story_structure_id);
CREATE INDEX IF NOT EXISTS idx_story_beats_scene ON story_beats(scene_id);

-- 21. timeline_events
CREATE TABLE IF NOT EXISTS timeline_events (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  story_date_label TEXT NOT NULL DEFAULT '',
  chronology_order INTEGER NOT NULL DEFAULT 0,
  narrative_order INTEGER NOT NULL DEFAULT 0,
  location TEXT NOT NULL DEFAULT '',
  character_ids_json TEXT NOT NULL DEFAULT '[]',
  storyline_track TEXT NOT NULL DEFAULT 'main',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_timeline_chronology ON timeline_events(project_id, chronology_order);
CREATE INDEX IF NOT EXISTS idx_timeline_narrative ON timeline_events(project_id, narrative_order);

-- 22. continuity_entries (new first-class entity)
CREATE TABLE IF NOT EXISTS continuity_entries (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  season_id TEXT REFERENCES seasons(id) ON DELETE SET NULL,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'prop',
  title TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  severity TEXT NOT NULL DEFAULT 'medium',
  resolved_at TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_continuity_proj_status ON continuity_entries(project_id, deleted_at, status);
CREATE INDEX IF NOT EXISTS idx_continuity_scene ON continuity_entries(scene_id);

-- 23. documents
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
  doc_type TEXT NOT NULL DEFAULT 'custom',
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  format_meta_json TEXT NOT NULL DEFAULT '{}',
  current_revision INTEGER NOT NULL DEFAULT 1,
  is_archived INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  deleted_at TEXT,
  last_opened_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_documents_ws_del_arch ON documents(workspace_id, deleted_at, is_archived);
CREATE INDEX IF NOT EXISTS idx_documents_proj_del ON documents(project_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_documents_ws_updated ON documents(workspace_id, updated_at);

-- 24. document_versions
CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_doc_versions_doc_num ON document_versions(document_id, version_number);

-- 25. notes
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  scene_id TEXT REFERENCES scenes(id) ON DELETE SET NULL,
  story_element_id TEXT REFERENCES story_elements(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  chapter_or_act TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  source_citation TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'general',
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision_clock INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_notes_ws_del ON notes(workspace_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_notes_proj_del ON notes(project_id, deleted_at);

-- 26. attachments
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
  idea_id TEXT REFERENCES ideas(id) ON DELETE SET NULL,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  storage_path TEXT NOT NULL,
  sha256 TEXT NOT NULL DEFAULT '',
  alt_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachments_ws ON attachments(workspace_id);
CREATE INDEX IF NOT EXISTS idx_attachments_proj ON attachments(project_id);
CREATE INDEX IF NOT EXISTS idx_attachments_doc ON attachments(document_id);

-- 27. tags
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#52525B',
  created_at TEXT NOT NULL,
  UNIQUE(workspace_id, name)
);

-- 28. tag_relations
CREATE TABLE IF NOT EXISTS tag_relations (
  id TEXT PRIMARY KEY NOT NULL,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(tag_id, entity_type, entity_id)
);
CREATE INDEX IF NOT EXISTS idx_tag_relations_entity ON tag_relations(entity_type, entity_id);

-- 29. export_jobs
CREATE TABLE IF NOT EXISTS export_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  screenplay_id TEXT REFERENCES screenplays(id) ON DELETE SET NULL,
  format TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'screenplay',
  status TEXT NOT NULL DEFAULT 'pending',
  file_path TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_export_jobs_ws_created ON export_jobs(workspace_id, created_at);

-- 30. import_jobs
CREATE TABLE IF NOT EXISTS import_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  screenplay_id TEXT REFERENCES screenplays(id) ON DELETE SET NULL,
  format TEXT NOT NULL,
  original_file_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  parsed_summary_json TEXT NOT NULL DEFAULT '{}',
  error_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_import_jobs_ws_created ON import_jobs(workspace_id, created_at);

-- 31. backup_records (new first-class entity)
CREATE TABLE IF NOT EXISTS backup_records (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  backup_type TEXT NOT NULL DEFAULT 'manual',
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  integrity_status TEXT NOT NULL DEFAULT 'verified',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_backup_records_ws_created ON backup_records(workspace_id, created_at);
