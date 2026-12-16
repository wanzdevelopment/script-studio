import { ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  CreateEpisodeInputSchema,
  CreateSeasonInputSchema,
  ReorderEpisodesInputSchema,
  UpdateEpisodeInputSchema,
  UpdateSeasonInputSchema,
} from "@shared/contracts/series.contract";
import {
  ProjectIdOnlySchema,
  ProjectScopedEntityDeleteInputSchema,
} from "@shared/contracts/story.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import {
  createEpisode,
  createSeason,
  deleteEpisode,
  deleteSeason,
  getSeriesHub,
  reorderEpisodes,
  updateEpisode,
  updateSeason,
} from "@main/services/series.service";
import { vaultService } from "@main/services/vault.service";

export function registerSeriesIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_GET_HUB,
    ProjectIdOnlySchema,
    (input) => getSeriesHub(vaultService.requireActiveContext(), input.projectId)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_SEASON_CREATE,
    CreateSeasonInputSchema,
    (input) => createSeason(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_SEASON_UPDATE,
    UpdateSeasonInputSchema,
    (input) => updateSeason(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_SEASON_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteSeason(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_EPISODE_CREATE,
    CreateEpisodeInputSchema,
    (input) => createEpisode(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_EPISODE_UPDATE,
    UpdateEpisodeInputSchema,
    (input) => updateEpisode(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_EPISODE_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteEpisode(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SERIES_EPISODE_REORDER,
    ReorderEpisodesInputSchema,
    (input) => reorderEpisodes(vaultService.requireActiveContext(), input)
  );
}
