import { ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  ArchiveProjectInputSchema,
  CreateProjectInputSchema,
  DeleteProjectInputSchema,
  ListProjectsInputSchema,
  ProjectIdInputSchema,
  UpdateProjectInputSchema,
} from "@shared/contracts/project.contract";
import { EmptyInputSchema } from "@shared/contracts/system.contract";
import { getAppConfigStore } from "@main/infrastructure/app-config-store";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import {
  archiveProject,
  createProject,
  deleteProject,
  duplicateProject,
  getDashboardSummary,
  getProjectDetail,
  listProjects,
  restoreProject,
  updateProject,
} from "@main/services/project.service";
import { vaultService } from "@main/services/vault.service";

export function registerProjectIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.DASHBOARD_GET_SUMMARY,
    EmptyInputSchema,
    () => {
      const ctx = vaultService.requireActiveContext();
      return getDashboardSummary(ctx);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_LIST,
    ListProjectsInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return listProjects(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_CREATE,
    CreateProjectInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return createProject(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_GET,
    ProjectIdInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      const detail = getProjectDetail(ctx, input.id);
      if (!detail) {
        throw new Error("Project not found");
      }
      return detail;
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_UPDATE,
    UpdateProjectInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return updateProject(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_ARCHIVE,
    ArchiveProjectInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return archiveProject(ctx, input.id, input.archived);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_RESTORE,
    ProjectIdInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return restoreProject(ctx, input.id);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_DELETE,
    DeleteProjectInputSchema,
    async (input) => {
      const ctx = vaultService.requireActiveContext();
      return deleteProject(ctx, input.id, input.permanent);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.PROJECTS_DUPLICATE,
    ProjectIdInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      const uiLanguage = getAppConfigStore().getConfig().uiLanguage;
      return duplicateProject(ctx, input.id, uiLanguage);
    }
  );
}
