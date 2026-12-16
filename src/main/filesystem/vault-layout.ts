import fs from "node:fs";
import path from "node:path";
import { createId } from "@paralleldrive/cuid2";
import { BRAND_CONFIG } from "@shared/config/brand";

export interface VaultManifest {
  vaultId: string;
  name: string;
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultPaths {
  root: string;
  manifestFile: string;
  dbFile: string;
  assetsDir: string;
  backupsDir: string;
  recoveryDir: string;
  exportsDir: string;
}

export function getVaultPaths(vaultRoot: string): VaultPaths {
  const root = path.resolve(vaultRoot);
  return {
    root,
    manifestFile: path.join(root, "vault.json"),
    dbFile: path.join(root, "script-studio.sqlite"),
    assetsDir: path.join(root, "assets"),
    backupsDir: path.join(root, "backups"),
    recoveryDir: path.join(root, "recovery"),
    exportsDir: path.join(root, "exports"),
  };
}

function writeManifestAtomic(filePath: string, manifest: VaultManifest): void {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(manifest, null, 2), "utf-8");
  fs.renameSync(tmpPath, filePath);
}

export function ensureVaultLayout(
  vaultRoot: string,
  options?: { name?: string; schemaVersion?: number }
): { paths: VaultPaths; manifest: VaultManifest } {
  const paths = getVaultPaths(vaultRoot);

  fs.mkdirSync(paths.root, { recursive: true });
  fs.mkdirSync(paths.assetsDir, { recursive: true });
  fs.mkdirSync(paths.backupsDir, { recursive: true });
  fs.mkdirSync(paths.recoveryDir, { recursive: true });
  fs.mkdirSync(paths.exportsDir, { recursive: true });

  const now = new Date().toISOString();
  const folderName = path.basename(paths.root) || BRAND_CONFIG.productName;

  let manifest: VaultManifest;
  if (fs.existsSync(paths.manifestFile)) {
    const raw = fs.readFileSync(paths.manifestFile, "utf-8");
    const parsed = JSON.parse(raw) as Partial<VaultManifest>;
    manifest = {
      vaultId:
        typeof parsed.vaultId === "string" && parsed.vaultId.trim()
          ? parsed.vaultId
          : createId(),
      name:
        options?.name ??
        (typeof parsed.name === "string" && parsed.name.trim()
          ? parsed.name
          : folderName),
      schemaVersion: options?.schemaVersion ?? parsed.schemaVersion ?? 0,
      appVersion: BRAND_CONFIG.version,
      createdAt:
        typeof parsed.createdAt === "string" ? parsed.createdAt : now,
      updatedAt: now,
    };
  } else {
    manifest = {
      vaultId: createId(),
      name: options?.name ?? folderName,
      schemaVersion: options?.schemaVersion ?? 0,
      appVersion: BRAND_CONFIG.version,
      createdAt: now,
      updatedAt: now,
    };
  }

  writeManifestAtomic(paths.manifestFile, manifest);
  return { paths, manifest };
}

export function updateVaultManifestSchemaVersion(
  manifestFile: string,
  schemaVersion: number
): VaultManifest {
  const raw = fs.readFileSync(manifestFile, "utf-8");
  const parsed = JSON.parse(raw) as VaultManifest;
  const next: VaultManifest = {
    ...parsed,
    schemaVersion,
    appVersion: BRAND_CONFIG.version,
    updatedAt: new Date().toISOString(),
  };
  writeManifestAtomic(manifestFile, next);
  return next;
}
