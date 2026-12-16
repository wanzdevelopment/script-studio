import fs from "node:fs";
import path from "node:path";

export type RecoveryEntityType = "screenplay" | "document";

export interface RecoverySnapshot {
  entityType: RecoveryEntityType;
  entityId: string;
  title: string;
  baseUpdatedAt: string;
  savedAt: string;
  payload: unknown;
}

function sanitizeSegment(value: string): string {
  const safe = value.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safe) {
    throw new Error("Invalid recovery identifier");
  }
  return safe;
}

function getSnapshotFilePath(
  recoveryDir: string,
  entityType: RecoveryEntityType,
  entityId: string
): string {
  const fileName = `${sanitizeSegment(entityType)}-${sanitizeSegment(entityId)}.json`;
  return path.join(path.resolve(recoveryDir), fileName);
}

export function writeRecoverySnapshot(
  recoveryDir: string,
  snapshot: RecoverySnapshot
): void {
  fs.mkdirSync(recoveryDir, { recursive: true });
  const targetPath = getSnapshotFilePath(
    recoveryDir,
    snapshot.entityType,
    snapshot.entityId
  );
  const tmpPath = `${targetPath}.${process.pid}.tmp`;
  const fd = fs.openSync(tmpPath, "w");
  try {
    fs.writeFileSync(fd, JSON.stringify(snapshot, null, 2), "utf-8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, targetPath);
}

export function readRecoverySnapshot(
  recoveryDir: string,
  entityType: RecoveryEntityType,
  entityId: string
): RecoverySnapshot | null {
  const targetPath = getSnapshotFilePath(recoveryDir, entityType, entityId);
  if (!fs.existsSync(targetPath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(targetPath, "utf-8");
    return JSON.parse(raw) as RecoverySnapshot;
  } catch {
    return null;
  }
}

export function listRecoverySnapshots(recoveryDir: string): RecoverySnapshot[] {
  if (!fs.existsSync(recoveryDir)) return [];
  const entries = fs.readdirSync(recoveryDir, { withFileTypes: true });
  const results: RecoverySnapshot[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    try {
      const raw = fs.readFileSync(path.join(recoveryDir, entry.name), "utf-8");
      const parsed = JSON.parse(raw) as RecoverySnapshot;
      if (parsed && parsed.entityType && parsed.entityId) {
        results.push(parsed);
      }
    } catch {
      // Skip malformed temp/partial snapshot
    }
  }

  return results.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function clearRecoverySnapshot(
  recoveryDir: string,
  entityType: RecoveryEntityType,
  entityId: string
): void {
  const targetPath = getSnapshotFilePath(recoveryDir, entityType, entityId);
  try {
    fs.unlinkSync(targetPath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") {
      throw err;
    }
  }
}
