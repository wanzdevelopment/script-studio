import { ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  ConvertIdeaInputSchema,
  CreateBeatInputSchema,
  CreateIdeaInputSchema,
  CreateNoteInputSchema,
  CreateStoryArcInputSchema,
  CreateStoryElementInputSchema,
  CreateStructureInputSchema,
  CreateTimelineEventInputSchema,
  EntityIdInputSchema,
  ListIdeasInputSchema,
  ProjectIdOnlySchema,
  ProjectScopedEntityDeleteInputSchema,
  ReorderBeatsInputSchema,
  SaveSynopsisSlotInputSchema,
  UpdateBeatInputSchema,
  UpdateIdeaInputSchema,
  UpdateNoteInputSchema,
  UpdateStoryArcInputSchema,
  UpdateStoryBibleInputSchema,
  UpdateStoryElementInputSchema,
  UpdateStructureInputSchema,
  UpdateTimelineEventInputSchema,
} from "@shared/contracts/story.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import {
  convertIdeaToProject,
  createIdea,
  deleteIdea,
  listIdeas,
  updateIdea,
} from "@main/services/idea.service";
import {
  createNote,
  createStoryArc,
  createStoryBeat,
  createStoryElement,
  createStoryStructure,
  createTimelineEvent,
  deleteNote,
  deleteStoryArc,
  deleteStoryBeat,
  deleteStoryElement,
  deleteStoryStructure,
  deleteTimelineEvent,
  getStoryHub,
  reorderStoryBeats,
  saveSynopsisSlot,
  updateNote,
  updateStoryArc,
  updateStoryBeat,
  updateStoryBible,
  updateStoryElement,
  updateStoryStructure,
  updateTimelineEvent,
} from "@main/services/story.service";
import { vaultService } from "@main/services/vault.service";

export function registerStoryIpcHandlers(): void {
  // Ideas
  registerValidatedHandler(ipcMain, IPC_CHANNELS.IDEAS_LIST, ListIdeasInputSchema, (input) =>
    listIdeas(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(ipcMain, IPC_CHANNELS.IDEAS_CREATE, CreateIdeaInputSchema, (input) =>
    createIdea(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(ipcMain, IPC_CHANNELS.IDEAS_UPDATE, UpdateIdeaInputSchema, (input) =>
    updateIdea(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(ipcMain, IPC_CHANNELS.IDEAS_DELETE, EntityIdInputSchema, (input) =>
    deleteIdea(vaultService.requireActiveContext(), input.id)
  );
  registerValidatedHandler(ipcMain, IPC_CHANNELS.IDEAS_CONVERT, ConvertIdeaInputSchema, (input) =>
    convertIdeaToProject(vaultService.requireActiveContext(), input)
  );

  // Story Hub
  registerValidatedHandler(ipcMain, IPC_CHANNELS.STORY_GET_HUB, ProjectIdOnlySchema, (input) =>
    getStoryHub(vaultService.requireActiveContext(), input.projectId)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_SAVE_SYNOPSIS_SLOT,
    SaveSynopsisSlotInputSchema,
    (input) => saveSynopsisSlot(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_UPDATE_BIBLE,
    UpdateStoryBibleInputSchema,
    (input) => updateStoryBible(vaultService.requireActiveContext(), input)
  );

  // Story Elements
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_ELEMENT_CREATE,
    CreateStoryElementInputSchema,
    (input) => createStoryElement(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_ELEMENT_UPDATE,
    UpdateStoryElementInputSchema,
    (input) => updateStoryElement(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_ELEMENT_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteStoryElement(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  // Story Arcs
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_ARC_CREATE,
    CreateStoryArcInputSchema,
    (input) => createStoryArc(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_ARC_UPDATE,
    UpdateStoryArcInputSchema,
    (input) => updateStoryArc(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_ARC_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteStoryArc(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  // Story Structures
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_STRUCTURE_CREATE,
    CreateStructureInputSchema,
    (input) => createStoryStructure(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_STRUCTURE_UPDATE,
    UpdateStructureInputSchema,
    (input) => updateStoryStructure(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_STRUCTURE_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteStoryStructure(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  // Story Beats
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_BEAT_CREATE,
    CreateBeatInputSchema,
    (input) => createStoryBeat(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_BEAT_UPDATE,
    UpdateBeatInputSchema,
    (input) => updateStoryBeat(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_BEAT_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteStoryBeat(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_BEAT_REORDER,
    ReorderBeatsInputSchema,
    (input) => reorderStoryBeats(vaultService.requireActiveContext(), input)
  );

  // Timeline
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_TIMELINE_CREATE,
    CreateTimelineEventInputSchema,
    (input) => createTimelineEvent(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_TIMELINE_UPDATE,
    UpdateTimelineEventInputSchema,
    (input) => updateTimelineEvent(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_TIMELINE_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteTimelineEvent(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );

  // Notes
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_NOTE_CREATE,
    CreateNoteInputSchema,
    (input) => createNote(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_NOTE_UPDATE,
    UpdateNoteInputSchema,
    (input) => updateNote(vaultService.requireActiveContext(), input)
  );
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.STORY_NOTE_DELETE,
    ProjectScopedEntityDeleteInputSchema,
    (input) =>
      deleteNote(
        vaultService.requireActiveContext(),
        input.projectId,
        input.id
      )
  );
}
