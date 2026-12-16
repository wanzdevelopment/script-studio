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
  SelectImportFileResponseDto,
} from "@shared/contracts/io.contract";
import type { IpcErrorCode, IpcResult } from "@shared/contracts/ipc-envelope";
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
  CompareScreenplayResultDto,
  CompareScreenplayVersionsInput,
  CreateScreenplayInput,
  CreateScreenplayVersionInput,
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

export class DesktopApiError extends Error {
  readonly code: IpcErrorCode;
  readonly details?: unknown;

  constructor(code: IpcErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "DesktopApiError";
    this.code = code;
    this.details = details;
  }
}

export function unwrapIpcResult<T>(result: IpcResult<T>): T {
  if (result.ok) {
    return result.data;
  }
  throw new DesktopApiError(
    result.error.code,
    result.error.message,
    result.error.details
  );
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("File read failed"));
    reader.readAsDataURL(file);
  });
}

export const desktopApi = {
  system: {
    async ping(input?: PingInput): Promise<PingResponse> {
      return unwrapIpcResult(await window.scriptStudio.system.ping(input));
    },
    async getInfo(): Promise<SystemInfoResponse> {
      return unwrapIpcResult(await window.scriptStudio.system.getInfo());
    },
    async getSecurityStatus(): Promise<SecurityStatusResponse> {
      return unwrapIpcResult(
        await window.scriptStudio.system.getSecurityStatus()
      );
    },
  },
  app: {
    async getConfig(): Promise<AppConfigResponse> {
      return unwrapIpcResult(await window.scriptStudio.app.getConfig());
    },
    async updatePreferences(
      input: UpdateAppPreferencesInput
    ): Promise<AppConfigResponse> {
      return unwrapIpcResult(
        await window.scriptStudio.app.updatePreferences(input)
      );
    },
    async selectVaultDirectory(): Promise<SelectVaultDirectoryResponse> {
      return unwrapIpcResult(
        await window.scriptStudio.app.selectVaultDirectory()
      );
    },
    async openVaultPath(
      input: OpenVaultPathInput
    ): Promise<AppConfigResponse> {
      return unwrapIpcResult(await window.scriptStudio.app.openVaultPath(input));
    },
    onMenuCommand(listener: (command: MenuCommand) => void): () => void {
      return window.scriptStudio.app.onMenuCommand(listener);
    },
  },
  vault: {
    async getStatus(): Promise<VaultStatusResponse> {
      return unwrapIpcResult(await window.scriptStudio.vault.getStatus());
    },
    async verifyIntegrity(): Promise<VaultIntegrityReport> {
      return unwrapIpcResult(await window.scriptStudio.vault.verifyIntegrity());
    },
    async selectLegacyDb(): Promise<SelectLegacyDbResponse> {
      return unwrapIpcResult(await window.scriptStudio.vault.selectLegacyDb());
    },
    async importLegacyDb(
      input: LegacyImportInput
    ): Promise<LegacyImportReport> {
      return unwrapIpcResult(
        await window.scriptStudio.vault.importLegacyDb(input)
      );
    },
    async listRecovery(): Promise<RecoverySnapshotSummary[]> {
      return unwrapIpcResult(await window.scriptStudio.vault.listRecovery());
    },
    async dismissRecovery(
      input: DismissRecoveryInput
    ): Promise<{ cleared: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.vault.dismissRecovery(input)
      );
    },
    async exportCopy(): Promise<ExportVaultCopyResultDto> {
      return unwrapIpcResult(await window.scriptStudio.vault.exportCopy());
    },
  },
  dashboard: {
    async getSummary(): Promise<DashboardSummaryDto> {
      return unwrapIpcResult(await window.scriptStudio.dashboard.getSummary());
    },
  },
  projects: {
    async list(input?: ListProjectsInput): Promise<ProjectListItemDto[]> {
      return unwrapIpcResult(await window.scriptStudio.projects.list(input));
    },
    async create(input: CreateProjectInput): Promise<ProjectDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.projects.create(input));
    },
    async get(id: string): Promise<ProjectDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.projects.get({ id }));
    },
    async update(input: UpdateProjectInput): Promise<ProjectDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.projects.update(input));
    },
    async archive(
      id: string,
      archived: boolean
    ): Promise<ProjectListItemDto> {
      return unwrapIpcResult(
        await window.scriptStudio.projects.archive({ id, archived })
      );
    },
    async restore(id: string): Promise<ProjectListItemDto> {
      return unwrapIpcResult(
        await window.scriptStudio.projects.restore({ id })
      );
    },
    async delete(
      id: string,
      permanent = false
    ): Promise<{ deleted: true; permanent: boolean }> {
      return unwrapIpcResult(
        await window.scriptStudio.projects.delete({ id, permanent })
      );
    },
    async duplicate(id: string): Promise<ProjectDetailDto> {
      return unwrapIpcResult(
        await window.scriptStudio.projects.duplicate({ id })
      );
    },
  },
  documents: {
    async list(input?: ListDocumentsInput): Promise<DocumentListItemDto[]> {
      return unwrapIpcResult(await window.scriptStudio.documents.list(input));
    },
    async create(input: CreateDocumentInput): Promise<DocumentDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.documents.create(input));
    },
    async get(id: string): Promise<DocumentDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.documents.get({ id }));
    },
    async update(input: UpdateDocumentInput): Promise<DocumentDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.documents.update(input));
    },
    async restore(id: string): Promise<DocumentDetailDto> {
      return unwrapIpcResult(
        await window.scriptStudio.documents.restore({ id })
      );
    },
    async delete(
      id: string,
      permanent = false
    ): Promise<{ deleted: true; permanent: boolean }> {
      return unwrapIpcResult(
        await window.scriptStudio.documents.delete({ id, permanent })
      );
    },
  },
  attachments: {
    async upload(input: UploadAttachmentInput): Promise<AttachmentDto> {
      return unwrapIpcResult(
        await window.scriptStudio.attachments.upload(input)
      );
    },
    async delete(id: string): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.attachments.delete({ id })
      );
    },
  },
  archive: {
    async getOverview(): Promise<ArchiveOverviewDto> {
      return unwrapIpcResult(await window.scriptStudio.archive.getOverview());
    },
  },
  search: {
    async global(input: GlobalSearchInput): Promise<GlobalSearchResponseDto> {
      return unwrapIpcResult(await window.scriptStudio.search.global(input));
    },
  },
  ideas: {
    async list(input?: ListIdeasInput): Promise<IdeaDto[]> {
      return unwrapIpcResult(await window.scriptStudio.ideas.list(input));
    },
    async create(input: CreateIdeaInput): Promise<IdeaDto> {
      return unwrapIpcResult(await window.scriptStudio.ideas.create(input));
    },
    async update(input: UpdateIdeaInput): Promise<IdeaDto> {
      return unwrapIpcResult(await window.scriptStudio.ideas.update(input));
    },
    async delete(id: string): Promise<{ deleted: true }> {
      return unwrapIpcResult(await window.scriptStudio.ideas.delete({ id }));
    },
    async convert(
      input: ConvertIdeaInput
    ): Promise<{ project: ProjectDetailDto; idea: IdeaDto }> {
      return unwrapIpcResult(await window.scriptStudio.ideas.convert(input));
    },
  },
  story: {
    async getHub(projectId: string): Promise<StoryHubOverviewDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.getHub({ projectId })
      );
    },
    async saveSynopsisSlot(
      input: SaveSynopsisSlotInput
    ): Promise<SynopsisSlotDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.saveSynopsisSlot(input)
      );
    },
    async updateBible(input: UpdateStoryBibleInput): Promise<StoryBibleDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.updateBible(input)
      );
    },
    async createElement(
      input: CreateStoryElementInput
    ): Promise<StoryElementDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.createElement(input)
      );
    },
    async updateElement(
      input: UpdateStoryElementInput
    ): Promise<StoryElementDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.updateElement(input)
      );
    },
    async deleteElement(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.story.deleteElement({ projectId, id })
      );
    },
    async createArc(input: CreateStoryArcInput): Promise<StoryArcDto> {
      return unwrapIpcResult(await window.scriptStudio.story.createArc(input));
    },
    async updateArc(input: UpdateStoryArcInput): Promise<StoryArcDto> {
      return unwrapIpcResult(await window.scriptStudio.story.updateArc(input));
    },
    async deleteArc(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.story.deleteArc({ projectId, id })
      );
    },
    async createStructure(
      input: CreateStructureInput
    ): Promise<StoryStructureDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.createStructure(input)
      );
    },
    async updateStructure(
      input: UpdateStructureInput
    ): Promise<StoryStructureDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.updateStructure(input)
      );
    },
    async deleteStructure(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.story.deleteStructure({ projectId, id })
      );
    },
    async createBeat(input: CreateBeatInput): Promise<StoryBeatDto> {
      return unwrapIpcResult(await window.scriptStudio.story.createBeat(input));
    },
    async updateBeat(input: UpdateBeatInput): Promise<StoryBeatDto> {
      return unwrapIpcResult(await window.scriptStudio.story.updateBeat(input));
    },
    async deleteBeat(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.story.deleteBeat({ projectId, id })
      );
    },
    async reorderBeats(input: ReorderBeatsInput): Promise<StoryBeatDto[]> {
      return unwrapIpcResult(
        await window.scriptStudio.story.reorderBeats(input)
      );
    },
    async createTimelineEvent(
      input: CreateTimelineEventInput
    ): Promise<TimelineEventDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.createTimelineEvent(input)
      );
    },
    async updateTimelineEvent(
      input: UpdateTimelineEventInput
    ): Promise<TimelineEventDto> {
      return unwrapIpcResult(
        await window.scriptStudio.story.updateTimelineEvent(input)
      );
    },
    async deleteTimelineEvent(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.story.deleteTimelineEvent({ projectId, id })
      );
    },
    async createNote(input: CreateNoteInput): Promise<NoteDto> {
      return unwrapIpcResult(await window.scriptStudio.story.createNote(input));
    },
    async updateNote(input: UpdateNoteInput): Promise<NoteDto> {
      return unwrapIpcResult(await window.scriptStudio.story.updateNote(input));
    },
    async deleteNote(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.story.deleteNote({ projectId, id })
      );
    },
  },
  series: {
    async getHub(projectId: string): Promise<SeriesHubDto> {
      return unwrapIpcResult(
        await window.scriptStudio.series.getHub({ projectId })
      );
    },
    async createSeason(input: CreateSeasonInput): Promise<SeasonDetailDto> {
      return unwrapIpcResult(
        await window.scriptStudio.series.createSeason(input)
      );
    },
    async updateSeason(input: UpdateSeasonInput): Promise<SeasonDetailDto> {
      return unwrapIpcResult(
        await window.scriptStudio.series.updateSeason(input)
      );
    },
    async deleteSeason(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.series.deleteSeason({ projectId, id })
      );
    },
    async createEpisode(input: CreateEpisodeInput): Promise<EpisodeSummaryDto> {
      return unwrapIpcResult(
        await window.scriptStudio.series.createEpisode(input)
      );
    },
    async updateEpisode(input: UpdateEpisodeInput): Promise<EpisodeSummaryDto> {
      return unwrapIpcResult(
        await window.scriptStudio.series.updateEpisode(input)
      );
    },
    async deleteEpisode(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.series.deleteEpisode({ projectId, id })
      );
    },
    async reorderEpisodes(
      input: ReorderEpisodesInput
    ): Promise<EpisodeSummaryDto[]> {
      return unwrapIpcResult(
        await window.scriptStudio.series.reorderEpisodes(input)
      );
    },
  },
  screenplays: {
    async create(input: CreateScreenplayInput): Promise<ScreenplayWorkspaceDto> {
      return unwrapIpcResult(await window.scriptStudio.screenplays.create(input));
    },
    async get(screenplayId: string): Promise<ScreenplayWorkspaceDto> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.get({ screenplayId })
      );
    },
    async saveContent(
      input: SaveScreenplayContentInput
    ): Promise<SaveScreenplayContentResultDto> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.saveContent(input)
      );
    },
    async updateScene(
      input: UpdateSceneMetaInput
    ): Promise<ScreenplayWorkspaceDto> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.updateScene(input)
      );
    },
    async reorderScenes(
      input: ReorderScenesInput
    ): Promise<ScreenplayWorkspaceDto> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.reorderScenes(input)
      );
    },
    async listVersions(
      screenplayId: string,
      includeSnapshot = false
    ): Promise<ScreenplayVersionDetailDto[]> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.listVersions({
          screenplayId,
          includeSnapshot,
        })
      );
    },
    async createVersion(
      input: CreateScreenplayVersionInput
    ): Promise<ScreenplayVersionDetailDto[]> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.createVersion(input)
      );
    },
    async restoreVersion(
      input: RestoreScreenplayVersionInput
    ): Promise<ScreenplayWorkspaceDto> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.restoreVersion(input)
      );
    },
    async compareVersions(
      input: CompareScreenplayVersionsInput
    ): Promise<CompareScreenplayResultDto> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.compareVersions(input)
      );
    },
    async writeRecovery(
      input: WriteScreenplayRecoveryInput
    ): Promise<{ savedAt: string }> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.writeRecovery(input)
      );
    },
    async clearRecovery(screenplayId: string): Promise<{ cleared: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.screenplays.clearRecovery({ screenplayId })
      );
    },
  },
  characters: {
    async listProject(projectId: string): Promise<ProjectCharactersHubDto> {
      return unwrapIpcResult(
        await window.scriptStudio.characters.listProject({ projectId })
      );
    },
    async create(input: CreateCharacterInput): Promise<CharacterDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.characters.create(input));
    },
    async update(input: UpdateCharacterInput): Promise<CharacterDetailDto> {
      return unwrapIpcResult(await window.scriptStudio.characters.update(input));
    },
    async delete(
      projectId: string,
      id: string
    ): Promise<{ deleted: true; unlinkedOnly: boolean }> {
      return unwrapIpcResult(
        await window.scriptStudio.characters.delete({ projectId, id })
      );
    },
    async syncSceneLinks(
      input: SyncSceneCharacterLinksInput
    ): Promise<{ sceneId: string; characterIds: string[] }> {
      return unwrapIpcResult(
        await window.scriptStudio.characters.syncSceneLinks(input)
      );
    },
    async createRelationship(
      input: CreateRelationshipInput
    ): Promise<CharacterRelationshipDto> {
      return unwrapIpcResult(
        await window.scriptStudio.characters.createRelationship(input)
      );
    },
    async updateRelationship(
      input: UpdateRelationshipInput
    ): Promise<CharacterRelationshipDto> {
      return unwrapIpcResult(
        await window.scriptStudio.characters.updateRelationship(input)
      );
    },
    async deleteRelationship(
      projectId: string,
      id: string
    ): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.characters.deleteRelationship({
          projectId,
          id,
        })
      );
    },
  },
  continuity: {
    async list(input: ListContinuityInput): Promise<ContinuityHubDto> {
      return unwrapIpcResult(await window.scriptStudio.continuity.list(input));
    },
    async create(
      input: CreateContinuityEntryInput
    ): Promise<ContinuityEntryDto> {
      return unwrapIpcResult(await window.scriptStudio.continuity.create(input));
    },
    async update(
      input: UpdateContinuityEntryInput
    ): Promise<ContinuityEntryDto> {
      return unwrapIpcResult(await window.scriptStudio.continuity.update(input));
    },
    async delete(projectId: string, id: string): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.continuity.delete({ projectId, id })
      );
    },
    async checkWarnings(projectId: string): Promise<ContinuityWarningDto[]> {
      return unwrapIpcResult(
        await window.scriptStudio.continuity.checkWarnings({ projectId })
      );
    },
  },
  io: {
    async exportToFile(
      input: ExportToFileInput
    ): Promise<ExportToFileResultDto> {
      return unwrapIpcResult(await window.scriptStudio.io.exportToFile(input));
    },
    async selectImportFile(): Promise<SelectImportFileResponseDto> {
      return unwrapIpcResult(await window.scriptStudio.io.selectImportFile());
    },
    async previewImportFile(filePath: string): Promise<ImportPreviewDto> {
      return unwrapIpcResult(
        await window.scriptStudio.io.previewImportFile({ filePath })
      );
    },
    async commitImportFile(
      input: CommitImportFileInput
    ): Promise<CommitImportResultDto> {
      return unwrapIpcResult(
        await window.scriptStudio.io.commitImportFile(input)
      );
    },
  },
  backups: {
    async list(): Promise<BackupRecordDto[]> {
      return unwrapIpcResult(await window.scriptStudio.backups.list());
    },
    async create(input?: CreateBackupInput): Promise<CreateBackupResultDto> {
      return unwrapIpcResult(await window.scriptStudio.backups.create(input));
    },
    async selectFile(): Promise<SelectBackupFileResponseDto> {
      return unwrapIpcResult(await window.scriptStudio.backups.selectFile());
    },
    async verify(input: VerifyBackupInput): Promise<BackupVerifyResultDto> {
      return unwrapIpcResult(await window.scriptStudio.backups.verify(input));
    },
    async restore(input: RestoreBackupInput): Promise<RestoreBackupResultDto> {
      return unwrapIpcResult(await window.scriptStudio.backups.restore(input));
    },
    async delete(backupId: string): Promise<{ deleted: true }> {
      return unwrapIpcResult(
        await window.scriptStudio.backups.delete({ backupId })
      );
    },
    async exportCopy(backupId: string): Promise<ExportBackupCopyResultDto> {
      return unwrapIpcResult(
        await window.scriptStudio.backups.exportCopy({ backupId })
      );
    },
  },
};
