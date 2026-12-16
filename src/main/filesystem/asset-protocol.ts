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

export function installAssetProtocolHandler(
  getContext: () => AssetVaultContext | null
): void {
  protocol.handle(ASSET_PROTOCOL_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      if (url.hostname !== "attachment") {
        return new Response("Forbidden asset host", { status: 403 });
      }

      const attachmentId = url.pathname.replace(/^\/+/, "");
      if (!attachmentId || attachmentId.includes("/")) {
        return new Response("Invalid attachment ID", { status: 400 });
      }

      const ctx = getContext();
      if (!ctx) {
        return new Response("No active vault", { status: 503 });
      }

      const record = findAttachmentById(ctx.db, attachmentId);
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
