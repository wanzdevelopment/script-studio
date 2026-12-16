import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { BRAND_CONFIG } from "@shared/config/brand";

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

export function isAllowedAssetMimeType(mimeType: string): boolean {
  return (BRAND_CONFIG.allowedAttachmentMimeTypes as readonly string[]).includes(
    mimeType
  );
}

export function resolveSafeAssetPath(
  assetsDir: string,
  relativePath: string
): string {
  if (!relativePath || relativePath.includes("\0")) {
    throw new Error("Invalid asset path");
  }
  if (path.isAbsolute(relativePath)) {
    throw new Error("Absolute asset path is forbidden");
  }

  const root = path.resolve(assetsDir);
  const fullPath = path.resolve(root, relativePath);
  const relativeCheck = path.relative(root, fullPath);

  if (
    !relativeCheck ||
    relativeCheck.startsWith("..") ||
    path.isAbsolute(relativeCheck)
  ) {
    throw new Error("Asset path escapes vault assets directory");
  }

  return fullPath;
}

export async function saveAssetFile(
  assetsDir: string,
  params: {
    workspaceId: string;
    mimeType: string;
    buffer: Buffer;
  }
): Promise<{ storagePath: string; sha256: string; fileSize: number }> {
  if (!isAllowedAssetMimeType(params.mimeType)) {
    throw new Error("UNSUPPORTED_FILE_TYPE");
  }
  if (params.buffer.byteLength > BRAND_CONFIG.maxAttachmentBytes) {
    throw new Error("FILE_TOO_LARGE");
  }

  const ext = MIME_TO_EXT[params.mimeType] ?? "";
  const safeWorkspaceSegment =
    params.workspaceId.replace(/[^a-zA-Z0-9_-]/g, "") || "default";
  const fileName = `${crypto.randomUUID()}${ext}`;
  const relativePath = path.join(safeWorkspaceSegment, fileName);
  const fullPath = resolveSafeAssetPath(assetsDir, relativePath);
  const sha256 = crypto.createHash("sha256").update(params.buffer).digest("hex");

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  const tmpPath = `${fullPath}.${process.pid}.tmp`;
  await fs.writeFile(tmpPath, params.buffer);
  await fs.rename(tmpPath, fullPath);

  return {
    storagePath: relativePath.split(path.sep).join("/"),
    sha256,
    fileSize: params.buffer.byteLength,
  };
}

export async function readAssetFile(
  assetsDir: string,
  relativeStoragePath: string
): Promise<Buffer> {
  const fullPath = resolveSafeAssetPath(assetsDir, relativeStoragePath);
  return fs.readFile(fullPath);
}

export async function deleteAssetFile(
  assetsDir: string,
  relativeStoragePath: string
): Promise<void> {
  try {
    const fullPath = resolveSafeAssetPath(assetsDir, relativeStoragePath);
    await fs.unlink(fullPath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") {
      throw err;
    }
  }
}
