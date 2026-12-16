import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { IPC_CHANNELS, IPC_EVENTS } from "@shared/constants/ipc-channels";
import type {
  AppConfigResponse,
  MenuCommand,
  OpenVaultPathInput,
  SelectVaultDirectoryResponse,
  UpdateAppPreferencesInput,
} from "@shared/contracts/app-config.contract";
import type {
  BackupRecordDto,
  BackupVerifyResultDto,
  CreateBackupInput,
  CreateBackupResultDto,
  DeleteBackupInput,
  ExportBackupCopyInput,
  ExportBackupCopyResultDto,
  RestoreBackupInput,
  RestoreBackupResultDto,
  SelectBackupFileResponseDto,
  VerifyBackupInput,
} from "@shared/contracts/backup.contract";
import type {
  CharacterDetailDto,
  CharacterRelationshipDto,
  ContinuityEntryDto,
  ContinuityHubDto,
  ContinuityWarningDto,
  CreateCharacterInput,
  CreateContinuityEntryInput,
  CreateRelationshipInput,
  DeleteCharacterInput,
  DeleteContinuityEntryInput,
  DeleteRelationshipInput,
  ListContinuityInput,
  ProjectCharactersHubDto,
  SyncSceneCharacterLinksInput,
  UpdateCharacterInput,
  UpdateContinuityEntryInput,
  UpdateRelationshipInput,
} from "@shared/contracts/character-continuity.contract";
import type {
  ArchiveOverviewDto,
  AttachmentDto,
  CreateDocumentInput,
  DocumentDetailDto,
  DocumentListItemDto,
  ListDocumentsInput,
  UpdateDocumentInput,
  UploadAttachmentInput,
} from "@shared/contracts/document.contract";
import type {
  CommitImportFileInput,
  CommitImportResultDto,
  ExportToFileInput,
  ExportToFileResultDto,
  ImportPreviewDto,
  PreviewImportFileInput,
  SelectImportFileResponseDto,
} from "@shared/contracts/io.contract";
import type { IpcResult } from "@shared/contracts/ipc-envelope";
import type {
  CreateProjectInput,
  DashboardSummaryDto,
  ListProjectsInput,
  ProjectDetailDto,
  ProjectListItemDto,
  UpdateProjectInput,
} from "@shared/contracts/project.contract";
import type {
  GlobalSearchInput,
  GlobalSearchResponseDto,
} from "@shared/contracts/search.contract";
import type {
  ClearScreenplayRecoveryInput,
  CompareScreenplayResultDto,
  CompareScreenplayVersionsInput,
  CreateScreenplayInput,
  CreateScreenplayVersionInput,
  GetScreenplayInput,
  ListScreenplayVersionsInput,
  ReorderScenesInput,
  RestoreScreenplayVersionInput,
  SaveScreenplayContentInput,
  SaveScreenplayContentResultDto,
  ScreenplayVersionDetailDto,
  ScreenplayWorkspaceDto,
  UpdateSceneMetaInput,
  WriteScreenplayRecoveryInput,
} from "@shared/contracts/screenplay.contract";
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
import type {
  ConvertIdeaInput,
  CreateBeatInput,
  CreateIdeaInput,
  CreateNoteInput,
  CreateStoryArcInput,
  CreateStoryElementInput,
  CreateStructureInput,
  CreateTimelineEventInput,
  IdeaDto,
  ListIdeasInput,
  NoteDto,
  ReorderBeatsInput,
  SaveSynopsisSlotInput,
  StoryArcDto,
  StoryBeatDto,
  StoryBibleDto,
  StoryElementDto,
  StoryHubOverviewDto,
  StoryStructureDto,
  SynopsisSlotDto,
  TimelineEventDto,
  UpdateBeatInput,
  UpdateIdeaInput,
  UpdateNoteInput,
  UpdateStoryArcInput,
  UpdateStoryBibleInput,
  UpdateStoryElementInput,
  UpdateStructureInput,
  UpdateTimelineEventInput,
} from "@shared/contracts/story.contract";
import type {
  PingInput,
  PingResponse,
  SecurityStatusResponse,
  SystemInfoResponse,
} from "@shared/contracts/system.contract";
import type {
  DismissRecoveryInput,
  ExportVaultCopyResultDto,
  LegacyImportInput,
  LegacyImportReport,
  RecoverySnapshotSummary,
  SelectLegacyDbResponse,
  VaultIntegrityReport,
  VaultStatusResponse,
} from "@shared/contracts/vault.contract";

export interface ScriptStudioApi {
  system: {
    ping: (input?: PingInput) => Promise<IpcResult<PingResponse>>;
    getInfo: () => Promise<IpcResult<SystemInfoResponse>>;
    getSecurityStatus: () => Promise<IpcResult<SecurityStatusResponse>>;
  };
  app: {
    getConfig: () => Promise<IpcResult<AppConfigResponse>>;
    updatePreferences: (
      input: UpdateAppPreferencesInput
    ) => Promise<IpcResult<AppConfigResponse>>;
    selectVaultDirectory: () => Promise<IpcResult<SelectVaultDirectoryResponse>>;
    openVaultPath: (
      input: OpenVaultPathInput
    ) => Promise<IpcResult<AppConfigResponse>>;
    onMenuCommand: (listener: (command: MenuCommand) => void) => () => void;
  };
  vault: {
    getStatus: () => Promise<IpcResult<VaultStatusResponse>>;
    verifyIntegrity: () => Promise<IpcResult<VaultIntegrityReport>>;
    selectLegacyDb: () => Promise<IpcResult<SelectLegacyDbResponse>>;
    importLegacyDb: (
      input: LegacyImportInput
    ) => Promise<IpcResult<LegacyImportReport>>;
    listRecovery: () => Promise<IpcResult<RecoverySnapshotSummary[]>>;
    dismissRecovery: (
      input: DismissRecoveryInput
    ) => Promise<IpcResult<{ cleared: true }>>;
    exportCopy: () => Promise<IpcResult<ExportVaultCopyResultDto>>;
  };
  dashboard: {
    getSummary: () => Promise<IpcResult<DashboardSummaryDto>>;
  };
  projects: {
    list: (input?: ListProjectsInput) => Promise<IpcResult<ProjectListItemDto[]>>;
    create: (input: CreateProjectInput) => Promise<IpcResult<ProjectDetailDto>>;
    get: (input: { id: string }) => Promise<IpcResult<ProjectDetailDto>>;
    update: (input: UpdateProjectInput) => Promise<IpcResult<ProjectDetailDto>>;
    archive: (input: {
      id: string;
      archived: boolean;
    }) => Promise<IpcResult<ProjectListItemDto>>;
    restore: (input: { id: string }) => Promise<IpcResult<ProjectListItemDto>>;
    delete: (input: {
      id: string;
      permanent?: boolean;
    }) => Promise<IpcResult<{ deleted: true; permanent: boolean }>>;
    duplicate: (input: { id: string }) => Promise<IpcResult<ProjectDetailDto>>;
  };
  documents: {
    list: (
      input?: ListDocumentsInput
    ) => Promise<IpcResult<DocumentListItemDto[]>>;
    create: (input: CreateDocumentInput) => Promise<IpcResult<DocumentDetailDto>>;
    get: (input: { id: string }) => Promise<IpcResult<DocumentDetailDto>>;
    update: (input: UpdateDocumentInput) => Promise<IpcResult<DocumentDetailDto>>;
    restore: (input: { id: string }) => Promise<IpcResult<DocumentDetailDto>>;
    delete: (input: {
      id: string;
      permanent?: boolean;
    }) => Promise<IpcResult<{ deleted: true; permanent: boolean }>>;
  };
  attachments: {
    upload: (input: UploadAttachmentInput) => Promise<IpcResult<AttachmentDto>>;
    delete: (input: { id: string }) => Promise<IpcResult<{ deleted: true }>>;
  };
  archive: {
    getOverview: () => Promise<IpcResult<ArchiveOverviewDto>>;
  };
  search: {
    global: (
      input: GlobalSearchInput
    ) => Promise<IpcResult<GlobalSearchResponseDto>>;
  };
  ideas: {
    list: (input?: ListIdeasInput) => Promise<IpcResult<IdeaDto[]>>;
    create: (input: CreateIdeaInput) => Promise<IpcResult<IdeaDto>>;
    update: (input: UpdateIdeaInput) => Promise<IpcResult<IdeaDto>>;
    delete: (input: { id: string }) => Promise<IpcResult<{ deleted: true }>>;
    convert: (
      input: ConvertIdeaInput
    ) => Promise<IpcResult<{ project: ProjectDetailDto; idea: IdeaDto }>>;
  };
  story: {
    getHub: (input: { projectId: string }) => Promise<IpcResult<StoryHubOverviewDto>>;
    saveSynopsisSlot: (
      input: SaveSynopsisSlotInput
    ) => Promise<IpcResult<SynopsisSlotDto>>;
    updateBible: (input: UpdateStoryBibleInput) => Promise<IpcResult<StoryBibleDto>>;
    createElement: (
      input: CreateStoryElementInput
    ) => Promise<IpcResult<StoryElementDto>>;
    updateElement: (
      input: UpdateStoryElementInput
    ) => Promise<IpcResult<StoryElementDto>>;
    deleteElement: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
    createArc: (input: CreateStoryArcInput) => Promise<IpcResult<StoryArcDto>>;
    updateArc: (input: UpdateStoryArcInput) => Promise<IpcResult<StoryArcDto>>;
    deleteArc: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
    createStructure: (
      input: CreateStructureInput
    ) => Promise<IpcResult<StoryStructureDto>>;
    updateStructure: (
      input: UpdateStructureInput
    ) => Promise<IpcResult<StoryStructureDto>>;
    deleteStructure: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
    createBeat: (input: CreateBeatInput) => Promise<IpcResult<StoryBeatDto>>;
    updateBeat: (input: UpdateBeatInput) => Promise<IpcResult<StoryBeatDto>>;
    deleteBeat: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
    reorderBeats: (
      input: ReorderBeatsInput
    ) => Promise<IpcResult<StoryBeatDto[]>>;
    createTimelineEvent: (
      input: CreateTimelineEventInput
    ) => Promise<IpcResult<TimelineEventDto>>;
    updateTimelineEvent: (
      input: UpdateTimelineEventInput
    ) => Promise<IpcResult<TimelineEventDto>>;
    deleteTimelineEvent: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
    createNote: (input: CreateNoteInput) => Promise<IpcResult<NoteDto>>;
    updateNote: (input: UpdateNoteInput) => Promise<IpcResult<NoteDto>>;
    deleteNote: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
  };
  series: {
    getHub: (input: { projectId: string }) => Promise<IpcResult<SeriesHubDto>>;
    createSeason: (input: CreateSeasonInput) => Promise<IpcResult<SeasonDetailDto>>;
    updateSeason: (input: UpdateSeasonInput) => Promise<IpcResult<SeasonDetailDto>>;
    deleteSeason: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
    createEpisode: (
      input: CreateEpisodeInput
    ) => Promise<IpcResult<EpisodeSummaryDto>>;
    updateEpisode: (
      input: UpdateEpisodeInput
    ) => Promise<IpcResult<EpisodeSummaryDto>>;
    deleteEpisode: (input: {
      projectId: string;
      id: string;
    }) => Promise<IpcResult<{ deleted: true }>>;
    reorderEpisodes: (
      input: ReorderEpisodesInput
    ) => Promise<IpcResult<EpisodeSummaryDto[]>>;
  };
  screenplays: {
    create: (
      input: CreateScreenplayInput
    ) => Promise<IpcResult<ScreenplayWorkspaceDto>>;
    get: (
      input: GetScreenplayInput
    ) => Promise<IpcResult<ScreenplayWorkspaceDto>>;
    saveContent: (
      input: SaveScreenplayContentInput
    ) => Promise<IpcResult<SaveScreenplayContentResultDto>>;
    updateScene: (
      input: UpdateSceneMetaInput
    ) => Promise<IpcResult<ScreenplayWorkspaceDto>>;
    reorderScenes: (
      input: ReorderScenesInput
    ) => Promise<IpcResult<ScreenplayWorkspaceDto>>;
    listVersions: (
      input: ListScreenplayVersionsInput
    ) => Promise<IpcResult<ScreenplayVersionDetailDto[]>>;
    createVersion: (
      input: CreateScreenplayVersionInput
    ) => Promise<IpcResult<ScreenplayVersionDetailDto[]>>;
    restoreVersion: (
      input: RestoreScreenplayVersionInput
    ) => Promise<IpcResult<ScreenplayWorkspaceDto>>;
    compareVersions: (
      input: CompareScreenplayVersionsInput
    ) => Promise<IpcResult<CompareScreenplayResultDto>>;
    writeRecovery: (
      input: WriteScreenplayRecoveryInput
    ) => Promise<IpcResult<{ savedAt: string }>>;
    clearRecovery: (
      input: ClearScreenplayRecoveryInput
    ) => Promise<IpcResult<{ cleared: true }>>;
  };
  characters: {
    listProject: (input: {
      projectId: string;
    }) => Promise<IpcResult<ProjectCharactersHubDto>>;
    create: (
      input: CreateCharacterInput
    ) => Promise<IpcResult<CharacterDetailDto>>;
    update: (
      input: UpdateCharacterInput
    ) => Promise<IpcResult<CharacterDetailDto>>;
    delete: (
      input: DeleteCharacterInput
    ) => Promise<IpcResult<{ deleted: true; unlinkedOnly: boolean }>>;
    syncSceneLinks: (
      input: SyncSceneCharacterLinksInput
    ) => Promise<IpcResult<{ sceneId: string; characterIds: string[] }>>;
    createRelationship: (
      input: CreateRelationshipInput
    ) => Promise<IpcResult<CharacterRelationshipDto>>;
    updateRelationship: (
      input: UpdateRelationshipInput
    ) => Promise<IpcResult<CharacterRelationshipDto>>;
    deleteRelationship: (
      input: DeleteRelationshipInput
    ) => Promise<IpcResult<{ deleted: true }>>;
  };
  continuity: {
    list: (input: ListContinuityInput) => Promise<IpcResult<ContinuityHubDto>>;
    create: (
      input: CreateContinuityEntryInput
    ) => Promise<IpcResult<ContinuityEntryDto>>;
    update: (
      input: UpdateContinuityEntryInput
    ) => Promise<IpcResult<ContinuityEntryDto>>;
    delete: (
      input: DeleteContinuityEntryInput
    ) => Promise<IpcResult<{ deleted: true }>>;
    checkWarnings: (input: {
      projectId: string;
    }) => Promise<IpcResult<ContinuityWarningDto[]>>;
  };
  io: {
    exportToFile: (
      input: ExportToFileInput
    ) => Promise<IpcResult<ExportToFileResultDto>>;
    selectImportFile: () => Promise<IpcResult<SelectImportFileResponseDto>>;
    previewImportFile: (
      input: PreviewImportFileInput
    ) => Promise<IpcResult<ImportPreviewDto>>;
    commitImportFile: (
      input: CommitImportFileInput
    ) => Promise<IpcResult<CommitImportResultDto>>;
  };
  backups: {
    list: () => Promise<IpcResult<BackupRecordDto[]>>;
    create: (
      input?: CreateBackupInput
    ) => Promise<IpcResult<CreateBackupResultDto>>;
    selectFile: () => Promise<IpcResult<SelectBackupFileResponseDto>>;
    verify: (
      input: VerifyBackupInput
    ) => Promise<IpcResult<BackupVerifyResultDto>>;
    restore: (
      input: RestoreBackupInput
    ) => Promise<IpcResult<RestoreBackupResultDto>>;
    delete: (input: DeleteBackupInput) => Promise<IpcResult<{ deleted: true }>>;
    exportCopy: (
      input: ExportBackupCopyInput
    ) => Promise<IpcResult<ExportBackupCopyResultDto>>;
  };
}

const scriptStudioApi: ScriptStudioApi = {
  system: {
    ping: (input?: PingInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_PING, input),
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_INFO),
    getSecurityStatus: () =>
      ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_SECURITY_STATUS),
  },
  app: {
    getConfig: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_CONFIG),
    updatePreferences: (input: UpdateAppPreferencesInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_UPDATE_PREFERENCES, input),
    selectVaultDirectory: () =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_SELECT_VAULT_DIRECTORY),
    openVaultPath: (input: OpenVaultPathInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_OPEN_VAULT_PATH, input),
    onMenuCommand: (listener: (command: MenuCommand) => void) => {
      const wrapped = (_event: IpcRendererEvent, command: MenuCommand) => {
        listener(command);
      };
      ipcRenderer.on(IPC_EVENTS.APP_MENU_COMMAND, wrapped);
      return () => {
        ipcRenderer.removeListener(IPC_EVENTS.APP_MENU_COMMAND, wrapped);
      };
    },
  },
  vault: {
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.VAULT_GET_STATUS),
    verifyIntegrity: () =>
      ipcRenderer.invoke(IPC_CHANNELS.VAULT_VERIFY_INTEGRITY),
    selectLegacyDb: () =>
      ipcRenderer.invoke(IPC_CHANNELS.VAULT_SELECT_LEGACY_DB),
    importLegacyDb: (input: LegacyImportInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.VAULT_IMPORT_LEGACY_DB, input),
    listRecovery: () => ipcRenderer.invoke(IPC_CHANNELS.VAULT_LIST_RECOVERY),
    dismissRecovery: (input: DismissRecoveryInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.VAULT_DISMISS_RECOVERY, input),
    exportCopy: () => ipcRenderer.invoke(IPC_CHANNELS.VAULT_EXPORT_COPY),
  },
  dashboard: {
    getSummary: () => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARD_GET_SUMMARY),
  },
  projects: {
    list: (input?: ListProjectsInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_LIST, input),
    create: (input: CreateProjectInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_CREATE, input),
    get: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_GET, input),
    update: (input: UpdateProjectInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_UPDATE, input),
    archive: (input: { id: string; archived: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_ARCHIVE, input),
    restore: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_RESTORE, input),
    delete: (input: { id: string; permanent?: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_DELETE, input),
    duplicate: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_DUPLICATE, input),
  },
  documents: {
    list: (input?: ListDocumentsInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_LIST, input),
    create: (input: CreateDocumentInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_CREATE, input),
    get: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_GET, input),
    update: (input: UpdateDocumentInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_UPDATE, input),
    restore: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_RESTORE, input),
    delete: (input: { id: string; permanent?: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_DELETE, input),
  },
  attachments: {
    upload: (input: UploadAttachmentInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.ATTACHMENTS_UPLOAD, input),
    delete: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.ATTACHMENTS_DELETE, input),
  },
  archive: {
    getOverview: () => ipcRenderer.invoke(IPC_CHANNELS.ARCHIVE_GET_OVERVIEW),
  },
  search: {
    global: (input: GlobalSearchInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.SEARCH_GLOBAL, input),
  },
  ideas: {
    list: (input?: ListIdeasInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.IDEAS_LIST, input),
    create: (input: CreateIdeaInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.IDEAS_CREATE, input),
    update: (input: UpdateIdeaInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.IDEAS_UPDATE, input),
    delete: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.IDEAS_DELETE, input),
    convert: (input: ConvertIdeaInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.IDEAS_CONVERT, input),
  },
  story: {
    getHub: (input) => ipcRenderer.invoke(IPC_CHANNELS.STORY_GET_HUB, input),
    saveSynopsisSlot: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_SAVE_SYNOPSIS_SLOT, input),
    updateBible: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_UPDATE_BIBLE, input),
    createElement: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_ELEMENT_CREATE, input),
    updateElement: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_ELEMENT_UPDATE, input),
    deleteElement: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_ELEMENT_DELETE, input),
    createArc: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_ARC_CREATE, input),
    updateArc: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_ARC_UPDATE, input),
    deleteArc: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_ARC_DELETE, input),
    createStructure: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_STRUCTURE_CREATE, input),
    updateStructure: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_STRUCTURE_UPDATE, input),
    deleteStructure: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_STRUCTURE_DELETE, input),
    createBeat: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_BEAT_CREATE, input),
    updateBeat: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_BEAT_UPDATE, input),
    deleteBeat: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_BEAT_DELETE, input),
    reorderBeats: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_BEAT_REORDER, input),
    createTimelineEvent: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_TIMELINE_CREATE, input),
    updateTimelineEvent: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_TIMELINE_UPDATE, input),
    deleteTimelineEvent: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_TIMELINE_DELETE, input),
    createNote: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_NOTE_CREATE, input),
    updateNote: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_NOTE_UPDATE, input),
    deleteNote: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.STORY_NOTE_DELETE, input),
  },
  series: {
    getHub: (input) => ipcRenderer.invoke(IPC_CHANNELS.SERIES_GET_HUB, input),
    createSeason: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERIES_SEASON_CREATE, input),
    updateSeason: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERIES_SEASON_UPDATE, input),
    deleteSeason: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERIES_SEASON_DELETE, input),
    createEpisode: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERIES_EPISODE_CREATE, input),
    updateEpisode: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERIES_EPISODE_UPDATE, input),
    deleteEpisode: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERIES_EPISODE_DELETE, input),
    reorderEpisodes: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERIES_EPISODE_REORDER, input),
  },
  screenplays: {
    create: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_CREATE, input),
    get: (input) => ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_GET, input),
    saveContent: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_SAVE_CONTENT, input),
    updateScene: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_UPDATE_SCENE, input),
    reorderScenes: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_REORDER_SCENES, input),
    listVersions: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_LIST_VERSIONS, input),
    createVersion: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_CREATE_VERSION, input),
    restoreVersion: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_RESTORE_VERSION, input),
    compareVersions: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_COMPARE_VERSIONS, input),
    writeRecovery: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_WRITE_RECOVERY, input),
    clearRecovery: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.SCREENPLAYS_CLEAR_RECOVERY, input),
  },
  characters: {
    listProject: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_LIST_PROJECT, input),
    create: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_CREATE, input),
    update: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_UPDATE, input),
    delete: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_DELETE, input),
    syncSceneLinks: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_SYNC_SCENE_LINKS, input),
    createRelationship: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_RELATIONSHIP_CREATE, input),
    updateRelationship: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_RELATIONSHIP_UPDATE, input),
    deleteRelationship: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_RELATIONSHIP_DELETE, input),
  },
  continuity: {
    list: (input) => ipcRenderer.invoke(IPC_CHANNELS.CONTINUITY_LIST, input),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.CONTINUITY_CREATE, input),
    update: (input) => ipcRenderer.invoke(IPC_CHANNELS.CONTINUITY_UPDATE, input),
    delete: (input) => ipcRenderer.invoke(IPC_CHANNELS.CONTINUITY_DELETE, input),
    checkWarnings: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONTINUITY_CHECK_WARNINGS, input),
  },
  io: {
    exportToFile: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.IO_EXPORT_TO_FILE, input),
    selectImportFile: () =>
      ipcRenderer.invoke(IPC_CHANNELS.IO_SELECT_IMPORT_FILE),
    previewImportFile: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.IO_PREVIEW_IMPORT_FILE, input),
    commitImportFile: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.IO_COMMIT_IMPORT_FILE, input),
  },
  backups: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_LIST),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_CREATE, input ?? {}),
    selectFile: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_SELECT_FILE),
    verify: (input) => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_VERIFY, input),
    restore: (input) => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_RESTORE, input),
    delete: (input) => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_DELETE, input),
    exportCopy: (input) =>
      ipcRenderer.invoke(IPC_CHANNELS.BACKUP_EXPORT_COPY, input),
  },
};

contextBridge.exposeInMainWorld("scriptStudio", scriptStudioApi);
