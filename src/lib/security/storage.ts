import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { BRAND_CONFIG } from "@/config/brand";

const MIME_TO_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    ".docx",
};

export function getStorageRoot(): string {
  const configured = process.env.STORAGE_DIR || "./storage/uploads";
  return path.resolve(process.cwd(), configured);
}

export function isAllowedMimeType(mimeType: string): boolean {
  return (BRAND_CONFIG.allowedAttachmentMimeTypes as readonly string[]).includes(
    mimeType
  );
}

export function resolveSafeStoragePath(relativeStoragePath: string): string {
  const root = getStorageRoot();
  const normalized = path.normalize(relativeStoragePath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.resolve(root, normalized);
  if (!fullPath.startsWith(root + path.sep) && fullPath !== root) {
    throw new Error("Invalid storage path");
  }
  return fullPath;
}

export async function saveUploadedFile(params: {
  workspaceId: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ storagePath: string }> {
  if (!isAllowedMimeType(params.mimeType)) {
    throw new Error("UNSUPPORTED_FILE_TYPE");
  }
  if (params.buffer.byteLength > BRAND_CONFIG.maxAttachmentBytes) {
    throw new Error("FILE_TOO_LARGE");
  }

  const ext = MIME_TO_EXT[params.mimeType] ?? "";
  const safeWorkspaceSegment = params.workspaceId.replace(/[^a-zA-Z0-9_-]/g, "");
  const fileId = `${crypto.randomUUID()}${ext}`;
  const relativePath = path.join(safeWorkspaceSegment, fileId);
  const fullPath = resolveSafeStoragePath(relativePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);

  return { storagePath: relativePath };
}

export async function readStoredFile(relativeStoragePath: string): Promise<Buffer> {
  const fullPath = resolveSafeStoragePath(relativeStoragePath);
  return fs.readFile(fullPath);
}

export async function deleteStoredFile(
  relativeStoragePath: string
): Promise<void> {
  try {
    const fullPath = resolveSafeStoragePath(relativeStoragePath);
    await fs.unlink(fullPath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") {
      throw err;
    }
  }
}
