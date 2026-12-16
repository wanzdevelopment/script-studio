import { ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  CheckContinuityWarningsInputSchema,
  CreateCharacterInputSchema,
  CreateContinuityEntryInputSchema,
  CreateRelationshipInputSchema,
  DeleteCharacterInputSchema,
  DeleteContinuityEntryInputSchema,
  DeleteRelationshipInputSchema,
  ListContinuityInputSchema,
  ListProjectCharactersInputSchema,
  SyncSceneCharacterLinksInputSchema,
  UpdateCharacterInputSchema,
  UpdateContinuityEntryInputSchema,
  UpdateRelationshipInputSchema,
} from "@shared/contracts/character-continuity.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import {
  createOrLinkCharacter,
  createRelationship,
  deleteCharacter,
  deleteRelationship,
  getProjectCharactersHub,
  syncSceneCharacterLinks,
  updateCharacter,
  updateRelationship,
} from "@main/services/character.service";
import {
  checkContinuityWarnings,
  createContinuityEntry,
  deleteContinuityEntry,
  getContinuityHub,
  updateContinuityEntry,
} from "@main/services/continuity.service";
import { vaultService } from "@main/services/vault.service";

export function registerCharacterContinuityIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_LIST_PROJECT,
    ListProjectCharactersInputSchema,
    (input) =>
      getProjectCharactersHub(vaultService.requireActiveContext(), input.projectId)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_CREATE,
    CreateCharacterInputSchema,
    (input) => createOrLinkCharacter(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_UPDATE,
    UpdateCharacterInputSchema,
    (input) => updateCharacter(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_DELETE,
    DeleteCharacterInputSchema,
    (input) =>
      deleteCharacter(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_SYNC_SCENE_LINKS,
    SyncSceneCharacterLinksInputSchema,
    (input) =>
      syncSceneCharacterLinks(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_RELATIONSHIP_CREATE,
    CreateRelationshipInputSchema,
    (input) => createRelationship(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_RELATIONSHIP_UPDATE,
    UpdateRelationshipInputSchema,
    (input) => updateRelationship(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CHARACTERS_RELATIONSHIP_DELETE,
    DeleteRelationshipInputSchema,
    (input) =>
      deleteRelationship(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CONTINUITY_LIST,
    ListContinuityInputSchema,
    (input) => getContinuityHub(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CONTINUITY_CREATE,
    CreateContinuityEntryInputSchema,
    (input) => createContinuityEntry(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CONTINUITY_UPDATE,
    UpdateContinuityEntryInputSchema,
    (input) => updateContinuityEntry(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CONTINUITY_DELETE,
    DeleteContinuityEntryInputSchema,
    (input) =>
      deleteContinuityEntry(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.CONTINUITY_CHECK_WARNINGS,
    CheckContinuityWarningsInputSchema,
    (input) =>
      checkContinuityWarnings(vaultService.requireActiveContext(), input.projectId)
  );
}
