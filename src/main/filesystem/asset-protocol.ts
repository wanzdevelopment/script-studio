import { protocol } from "electron";
import { findAttachmentById } from "@main/database/repositories/attachment.repository";
import type { VaultDb } from "@main/database/connection";
import { readAssetFile } from "@main/filesystem/asset-storage";
import { logger } from "@main/infrastructure/logger";

export const ASSET_PROTOCOL_SCHEME = "ss-asset";

export interface AssetVaultContext {
  db: VaultDb;
  assetsDir: string;
}

export function registerAssetProtocolScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: ASSET_PROTOCOL_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: false,
      },
    },
  ]);
}

export type ParsedAssetUrl =
  | { ok: true; attachmentId: string }
  | { ok: false; status: 400 | 403; reason: string };

const SAFE_ATTACHMENT_ID_RE = /^[a-zA-Z0-9_-]+$/;

export function parseAssetProtocolUrl(rawUrl: string): ParsedAssetUrl {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, reason: "Malformed asset URL" };
  }

  if (url.protocol !== `${ASSET_PROTOCOL_SCHEME}:`) {
    return { ok: false, status: 403, reason: "Unsupported asset scheme" };
  }

  if (url.hostname !== "attachment") {
    return { ok: false, status: 403, reason: "Forbidden asset host" };
  }

  const rawSegment = url.pathname.replace(/^\/+/, "");
  if (!rawSegment) {
    return { ok: false, status: 400, reason: "Invalid attachment ID" };
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawSegment);
  } catch {
    return { ok: false, status: 400, reason: "Malformed attachment encoding" };
  }

  if (
    !decoded ||
    decoded.includes("/") ||
    decoded.includes("\\") ||
    decoded.includes("..") ||
    decoded.includes("\0") ||
    !SAFE_ATTACHMENT_ID_RE.test(decoded)
  ) {
    return { ok: false, status: 400, reason: "Invalid attachment ID" };
  }

  return { ok: true, attachmentId: decoded };
}

export function installAssetProtocolHandler(
  getContext: () => AssetVaultContext | null
): void {
  protocol.handle(ASSET_PROTOCOL_SCHEME, async (request) => {
    try {
      const parsed = parseAssetProtocolUrl(request.url);
      if (!parsed.ok) {
        return new Response(parsed.reason, { status: parsed.status });
      }

      const ctx = getContext();
      if (!ctx) {
        return new Response("No active vault", { status: 503 });
      }

      const record = findAttachmentById(ctx.db, parsed.attachmentId);
      if (!record) {
        return new Response("Attachment not found", { status: 404 });
      }

      const fileBuffer = await readAssetFile(ctx.assetsDir, record.storagePath);
      return new Response(new Uint8Array(fileBuffer), {
        status: 200,
        headers: {
          "Content-Type": record.mimeType || "application/octet-stream",
          "Content-Length": String(fileBuffer.byteLength),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=300",
        },
      });
    } catch (err) {
      logger.warn("AssetProtocol", "Failed to serve asset", {
        url: request.url,
        error: err instanceof Error ? err.message : String(err),
      });
      return new Response("Asset unavailable", { status: 404 });
    }
  });
}
