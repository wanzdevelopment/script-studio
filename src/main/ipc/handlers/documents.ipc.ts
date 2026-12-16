import { ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  CreateDocumentInputSchema,
  DeleteAttachmentInputSchema,
  DeleteDocumentInputSchema,
  DocumentIdInputSchema,
  ListDocumentsInputSchema,
  UpdateDocumentInputSchema,
  UploadAttachmentInputSchema,
} from "@shared/contracts/document.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import {
  createDocument,
  deleteAttachment,
  deleteDocument,
  getDocumentDetail,
  listDocuments,
  restoreDocument,
  updateDocument,
  uploadAttachment,
} from "@main/services/document.service";
import { vaultService } from "@main/services/vault.service";

export function registerDocumentIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.DOCUMENTS_LIST,
    ListDocumentsInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return listDocuments(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.DOCUMENTS_CREATE,
    CreateDocumentInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return createDocument(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.DOCUMENTS_GET,
    DocumentIdInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      const detail = getDocumentDetail(ctx, input.id);
      if (!detail) {
        throw new Error("Document not found");
      }
      return detail;
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.DOCUMENTS_UPDATE,
    UpdateDocumentInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return updateDocument(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.DOCUMENTS_RESTORE,
    DocumentIdInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return restoreDocument(ctx, input.id);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.DOCUMENTS_DELETE,
    DeleteDocumentInputSchema,
    async (input) => {
      const ctx = vaultService.requireActiveContext();
      return deleteDocument(ctx, input.id, input.permanent);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.ATTACHMENTS_UPLOAD,
    UploadAttachmentInputSchema,
    async (input) => {
      const ctx = vaultService.requireActiveContext();
      return uploadAttachment(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.ATTACHMENTS_DELETE,
    DeleteAttachmentInputSchema,
    async (input) => {
      const ctx = vaultService.requireActiveContext();
      return deleteAttachment(ctx, input.id);
    }
  );
}
