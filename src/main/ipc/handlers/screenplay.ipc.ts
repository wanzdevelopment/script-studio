import { ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  ClearScreenplayRecoveryInputSchema,
  CompareScreenplayVersionsInputSchema,
  CreateScreenplayInputSchema,
  CreateScreenplayVersionInputSchema,
  GetScreenplayInputSchema,
  ListScreenplayVersionsInputSchema,
  ReorderScenesInputSchema,
  RestoreScreenplayVersionInputSchema,
  SaveScreenplayContentInputSchema,
  UpdateSceneMetaInputSchema,
  WriteScreenplayRecoveryInputSchema,
} from "@shared/contracts/screenplay.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import {
  clearScreenplayRecovery,
  compareScreenplayVersions,
  createScreenplay,
  createScreenplayVersion,
  getScreenplayWorkspace,
  listScreenplayVersions,
  reorderScenes,
  restoreScreenplayVersion,
  saveScreenplayContent,
  updateSceneMeta,
  writeScreenplayRecovery,
} from "@main/services/screenplay.service";
import { vaultService } from "@main/services/vault.service";

export function registerScreenplayIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_CREATE,
    CreateScreenplayInputSchema,
    (input) => createScreenplay(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_GET,
    GetScreenplayInputSchema,
    (input) =>
      getScreenplayWorkspace(
        vaultService.requireActiveContext(),
        input.screenplayId
      )
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_SAVE_CONTENT,
    SaveScreenplayContentInputSchema,
    (input) => saveScreenplayContent(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_UPDATE_SCENE,
    UpdateSceneMetaInputSchema,
    (input) => updateSceneMeta(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_REORDER_SCENES,
    ReorderScenesInputSchema,
    (input) => reorderScenes(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_LIST_VERSIONS,
    ListScreenplayVersionsInputSchema,
    (input) =>
      listScreenplayVersions(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_CREATE_VERSION,
    CreateScreenplayVersionInputSchema,
    (input) =>
      createScreenplayVersion(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_RESTORE_VERSION,
    RestoreScreenplayVersionInputSchema,
    (input) =>
      restoreScreenplayVersion(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_COMPARE_VERSIONS,
    CompareScreenplayVersionsInputSchema,
    (input) =>
      compareScreenplayVersions(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_WRITE_RECOVERY,
    WriteScreenplayRecoveryInputSchema,
    (input) =>
      writeScreenplayRecovery(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SCREENPLAYS_CLEAR_RECOVERY,
    ClearScreenplayRecoveryInputSchema,
    (input) =>
      clearScreenplayRecovery(vaultService.requireActiveContext(), input)
  );
}
