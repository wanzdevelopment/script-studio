import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Copy,
  Download,
  FileWarning,
  FolderOutput,
  HardDriveDownload,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  BackupRecordDto,
  BackupVerifyResultDto,
  RestoreBackupResultDto,
} from "@shared/contracts/backup.contract";
import type { RecoverySnapshotSummary } from "@shared/contracts/vault.contract";
import { desktopApi } from "@renderer/api/client";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { ConfirmDialog, Modal } from "@renderer/components/ui/Modal";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";
import { useI18n } from "@renderer/providers/I18nProvider";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatDateTime(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(locale === "vi" ? "vi-VN" : "en-US");
}

function typeLabel(
  type: BackupRecordDto["backupType"],
  isVi: boolean
): string {
  switch (type) {
    case "manual":
      return isVi ? "Thủ công" : "Manual";
    case "auto":
      return isVi ? "Tự động" : "Auto";
    case "pre_restore":
      return isVi ? "Trước khôi phục" : "Pre-restore";
    case "pre_migration":
      return isVi ? "Trước nâng cấp" : "Pre-migration";
  }
}

function integrityTone(status: BackupRecordDto["integrityStatus"]) {
  switch (status) {
    case "verified":
      return "saved" as const;
    case "corrupted":
    case "missing":
      return "danger" as const;
    default:
      return "warning" as const;
  }
}

function integrityLabel(
  status: BackupRecordDto["integrityStatus"],
  isVi: boolean
): string {
  switch (status) {
    case "verified":
      return isVi ? "Đã xác thực" : "Verified";
    case "corrupted":
      return isVi ? "Lỗi kiểm tra" : "Corrupted";
    case "missing":
      return isVi ? "Thiếu file" : "Missing";
    default:
      return isVi ? "Chưa kiểm tra" : "Unverified";
  }
}

export function BackupRecoveryPanel({
  onVaultRestored,
}: {
  onVaultRestored?: () => void;
}) {
  const { locale } = useI18n();
  const { config, updatePreferences } = useAppConfig();
  const isVi = locale === "vi";

  const [backups, setBackups] = useState<BackupRecordDto[]>([]);
  const [recoveryList, setRecoveryList] = useState<RecoverySnapshotSummary[]>(
    []
  );
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [verifyReport, setVerifyReport] =
    useState<BackupVerifyResultDto | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<{
    backupId?: string;
    filePath?: string;
    verify: BackupVerifyResultDto;
  } | null>(null);
  const [lastRestoreResult, setLastRestoreResult] =
    useState<RestoreBackupResultDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BackupRecordDto | null>(
    null
  );

  const loadData = useCallback(async () => {
    try {
      const [backupRows, recoveryRows] = await Promise.all([
        desktopApi.backups.list(),
        desktopApi.vault.listRecovery(),
      ]);
      setBackups(backupRows);
      setRecoveryList(recoveryRows);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, config?.activeVaultPath]);

  async function handleCreateBackup(saveExternalCopy = false) {
    setBusy(true);
    setBannerError(null);
    setBannerMessage(null);
    try {
      const res = await desktopApi.backups.create({
        backupType: "manual",
        notes: notes.trim(),
        saveExternalCopy,
      });
      setNotes("");
      setBannerMessage(
        isVi
          ? `Đã tạo bản sao lưu ${res.backup.fileName} (${formatBytes(res.backup.fileSize)}).${res.externalCopyPath ? ` Bản sao ngoài: ${res.externalCopyPath}` : ""}`
          : `Created backup ${res.backup.fileName} (${formatBytes(res.backup.fileSize)}).${res.externalCopyPath ? ` External copy: ${res.externalCopyPath}` : ""}`
      );
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyBackup(backupId: string) {
    setBusy(true);
    setBannerError(null);
    setVerifyReport(null);
    try {
      const result = await desktopApi.backups.verify({ backupId });
      setVerifyReport(result);
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePrepareRestoreFromRow(row: BackupRecordDto) {
    setBusy(true);
    setBannerError(null);
    try {
      const verify = await desktopApi.backups.verify({ backupId: row.id });
      setRestoreTarget({ backupId: row.id, verify });
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePrepareRestoreFromFile() {
    setBannerError(null);
    const picked = await desktopApi.backups.selectFile();
    if (picked.canceled || !picked.filePath) return;

    setBusy(true);
    try {
      const verify = await desktopApi.backups.verify({
        filePath: picked.filePath,
      });
      setRestoreTarget({ filePath: picked.filePath, verify });
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRestore() {
    if (!restoreTarget) return;
    setBusy(true);
    setBannerError(null);
    setBannerMessage(null);
    try {
      const res = await desktopApi.backups.restore({
        backupId: restoreTarget.backupId,
        filePath: restoreTarget.filePath,
      });
      setLastRestoreResult(res);
      setRestoreTarget(null);
      if (res.ok) {
        setBannerMessage(
          isVi
            ? `Khôi phục Vault thành công (${res.restoredAssetsCount} tệp đính kèm). Đã tự động lưu bản an toàn trước khôi phục: ${res.preRestoreBackup?.fileName ?? ""}`
            : `Vault restored successfully (${res.restoredAssetsCount} attachments). Auto safety backup saved: ${res.preRestoreBackup?.fileName ?? ""}`
        );
        onVaultRestored?.();
      } else {
        setBannerError(res.errors.join("; "));
      }
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleExportBackupCopy(backupId: string) {
    setBusy(true);
    setBannerError(null);
    setBannerMessage(null);
    try {
      const res = await desktopApi.backups.exportCopy(backupId);
      if (!res.canceled && res.destinationPath) {
        setBannerMessage(
          isVi
            ? `Đã xuất bản sao lưu tới ${res.destinationPath}`
            : `Exported backup copy to ${res.destinationPath}`
        );
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteBackup() {
    if (!pendingDelete) return;
    setBusy(true);
    setBannerError(null);
    try {
      await desktopApi.backups.delete(pendingDelete.id);
      setPendingDelete(null);
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleExportPortableVault() {
    setBusy(true);
    setBannerError(null);
    setBannerMessage(null);
    try {
      const res = await desktopApi.vault.exportCopy();
      if (!res.canceled && res.destinationPath) {
        setBannerMessage(
          isVi
            ? `Đã sao chép toàn bộ Vault sang ${res.destinationPath} (${res.copiedAssetsCount} tệp đính kèm).`
            : `Exported portable Vault copy to ${res.destinationPath} (${res.copiedAssetsCount} attachments).`
        );
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDismissRecovery(item: RecoverySnapshotSummary) {
    setBusy(true);
    setBannerError(null);
    try {
      await desktopApi.vault.dismissRecovery({
        entityType: item.entityType,
        entityId: item.entityId,
      });
      await loadData();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {isVi
                ? "Sao lưu, Khôi phục & Xuất Vault di động"
                : "Backup, Restore & Portable Vault"}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {isVi
                ? "Tạo gói sao lưu .ssbackup.zip gồm SQLite (VACUUM INTO), vault.json, toàn bộ assets và mã kiểm tra SHA-256."
                : "Create verified .ssbackup.zip snapshots with SQLite (VACUUM INTO), vault.json, attachments, and SHA-256 checksums."}
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void loadData()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {isVi ? "Làm mới" : "Refresh"}
          </Button>
        </div>

        {/* Auto-backup preferences */}
        <div className="mt-4 grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              {isVi ? "Sao lưu tự động định kỳ" : "Automatic Backups"}
            </div>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                variant={config?.autoBackupEnabled ? "primary" : "secondary"}
                onClick={() =>
                  void updatePreferences({ autoBackupEnabled: true })
                }
              >
                {isVi ? "Bật" : "Enabled"}
              </Button>
              <Button
                size="sm"
                variant={!config?.autoBackupEnabled ? "primary" : "secondary"}
                onClick={() =>
                  void updatePreferences({ autoBackupEnabled: false })
                }
              >
                {isVi ? "Tắt" : "Disabled"}
              </Button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              {isVi ? "Chu kỳ tự động sao lưu" : "Auto-backup Interval"}
            </label>
            <select
              value={config?.autoBackupIntervalHours ?? 24}
              disabled={!config?.autoBackupEnabled}
              onChange={(e) =>
                void updatePreferences({
                  autoBackupIntervalHours: Number(e.target.value),
                })
              }
              className="mt-2 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value={6}>{isVi ? "Mỗi 6 giờ" : "Every 6 hours"}</option>
              <option value={12}>
                {isVi ? "Mỗi 12 giờ" : "Every 12 hours"}
              </option>
              <option value={24}>
                {isVi ? "Mỗi 24 giờ (Khuyên dùng)" : "Every 24 hours"}
              </option>
              <option value={48}>{isVi ? "Mỗi 48 giờ" : "Every 48 hours"}</option>
              <option value={168}>{isVi ? "Mỗi 7 ngày" : "Every 7 days"}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              {isVi ? "Số bản sao lưu tự động giữ lại" : "Auto-backups to Keep"}
            </label>
            <select
              value={config?.maxAutoBackups ?? 10}
              disabled={!config?.autoBackupEnabled}
              onChange={(e) =>
                void updatePreferences({
                  maxAutoBackups: Number(e.target.value),
                })
              }
              className="mt-2 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={30}>30</option>
            </select>
          </div>
        </div>

        {/* Manual creation + restore + portable export */}
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isVi
                  ? "Ghi chú bản sao lưu (tuỳ chọn, VD: Trước khi chốt bản nháp tập 1)"
                  : "Backup note (optional, e.g. Before locking Ep 1 draft)"
              }
              className="flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => void handleCreateBackup(false)}
              >
                <Archive className="h-3.5 w-3.5" />
                {isVi ? "Tạo sao lưu ngay" : "Create Backup Now"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void handleCreateBackup(true)}
              >
                <Download className="h-3.5 w-3.5" />
                {isVi ? "Sao lưu & Lưu ra ngoài..." : "Backup & Save Copy..."}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void handlePrepareRestoreFromFile()}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isVi
                ? "Khôi phục từ file .ssbackup.zip..."
                : "Restore from Backup File..."}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void handleExportPortableVault()}
            >
              <FolderOutput className="h-3.5 w-3.5" />
              {isVi
                ? "Xuất bản sao Vault di động..."
                : "Export Portable Vault Copy..."}
            </Button>
          </div>
        </div>

        {bannerError && (
          <div
            className="mt-4 flex items-start gap-2 rounded-md border p-3 text-xs"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="break-all">{bannerError}</span>
          </div>
        )}

        {bannerMessage && (
          <div
            className="mt-4 flex items-start gap-2 rounded-md border p-3 text-xs"
            style={{
              borderColor: "var(--status-saved)",
              backgroundColor: "var(--status-saved-bg)",
              color: "var(--status-saved)",
            }}
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="break-all">{bannerMessage}</span>
          </div>
        )}

        {verifyReport && (
          <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">
                {isVi
                  ? "Kết quả xác thực gói sao lưu"
                  : "Backup Verification Report"}
              </span>
              <Badge tone={verifyReport.ok ? "saved" : "danger"}>
                {verifyReport.ok
                  ? isVi
                    ? "HỢP LỆ"
                    : "VERIFIED"
                  : isVi
                    ? "HỎNG / BỊ SỬA ĐỔI"
                    : "FAILED"}
              </Badge>
            </div>
            <div className="mt-2 space-y-1 font-mono text-[var(--text-secondary)]">
              <div className="break-all">{verifyReport.filePath}</div>
              <div>
                SQLite integrity: {verifyReport.dbIntegrityMessages.join(", ") || "N/A"} | FK violations: {verifyReport.foreignKeyViolationsCount}
              </div>
              <div>
                Verified assets: {verifyReport.verifiedAssetsCount} | SHA-256:{" "}
                {verifyReport.archiveSha256.slice(0, 16)}...
              </div>
              {verifyReport.errors.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-[var(--status-danger)]">
                  {verifyReport.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {lastRestoreResult?.ok && lastRestoreResult.preRestoreBackup && (
          <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
            {isVi ? "Schema khôi phục:" : "Restored schema:"} v
            {lastRestoreResult.schemaVersion} |{" "}
            {isVi ? "Ảnh toàn vẹn pre-restore:" : "Pre-restore safety archive:"}{" "}
            <code className="font-mono">
              {lastRestoreResult.preRestoreBackup.fileName}
            </code>
          </div>
        )}

        {/* Backup History */}
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {isVi ? "Lịch sử sao lưu trong Vault" : "Vault Backup History"} (
            {backups.length})
          </h3>

          {backups.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              {isVi
                ? "Chưa có bản sao lưu nào trong Vault này."
                : "No backups recorded in this Vault yet."}
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {backups.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-mono text-xs font-medium text-[var(--text-primary)]">
                        {row.fileName}
                      </span>
                      <Badge tone="neutral">
                        {typeLabel(row.backupType, isVi)}
                      </Badge>
                      <Badge tone={integrityTone(row.integrityStatus)}>
                        {integrityLabel(row.integrityStatus, isVi)}
                      </Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                      <span>{formatDateTime(row.createdAt, locale)}</span>
                      <span>{formatBytes(row.fileSize)}</span>
                      <span className="font-mono">
                        SHA-256: {row.sha256.slice(0, 12)}…
                      </span>
                    </div>
                    {row.notes && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {row.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy || !row.existsOnDisk}
                      onClick={() => void handleVerifyBackup(row.id)}
                      title={isVi ? "Kiểm tra SHA-256 & SQLite" : "Verify"}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {isVi ? "Kiểm tra" : "Verify"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy || !row.existsOnDisk}
                      onClick={() => void handleExportBackupCopy(row.id)}
                      title={isVi ? "Xuất bản sao" : "Export Copy"}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {isVi ? "Xuất" : "Export"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy || !row.existsOnDisk}
                      onClick={() => void handlePrepareRestoreFromRow(row)}
                    >
                      <HardDriveDownload className="h-3.5 w-3.5" />
                      {isVi ? "Khôi phục" : "Restore"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setPendingDelete(row)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Crash Recovery Journal Section */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center gap-2">
          <FileWarning className="h-4 w-4 text-[var(--accent-primary)]" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {isVi
              ? "Bản nháp khôi phục sau sự cố (Crash Recovery)"
              : "Pending Crash Recovery Drafts"}
          </h2>
        </div>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {isVi
            ? "Các bản ghi nháp chưa kịp lưu vào SQLite được lưu tự động trong thư mục recovery/."
            : "Unsaved local drafts written safely to recovery/ during editing."}
        </p>

        {recoveryList.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            {isVi
              ? "Không có bản nháp khôi phục nào đang chờ."
              : "No pending crash recovery snapshots."}
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {recoveryList.map((item) => (
              <div
                key={`${item.entityType}-${item.entityId}`}
                className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      {item.title || item.entityId}
                    </span>
                    <Badge tone="warning">
                      {item.entityType === "screenplay"
                        ? isVi
                          ? "Kịch bản"
                          : "Screenplay"
                        : isVi
                          ? "Tài liệu"
                          : "Document"}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {isVi ? "Lưu lúc:" : "Saved at:"}{" "}
                    {formatDateTime(item.savedAt, locale)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    to={
                      item.entityType === "screenplay"
                        ? `/screenplays/${item.entityId}`
                        : `/documents/${item.entityId}`
                    }
                  >
                    <Button size="sm" variant="secondary">
                      {isVi ? "Mở lại" : "Open"}
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleDismissRecovery(item)}
                  >
                    {isVi ? "Bỏ qua" : "Dismiss"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Restore confirmation modal */}
      <Modal
        open={Boolean(restoreTarget)}
        title={
          isVi ? "Xác nhận khôi phục Vault" : "Confirm Vault Restore"
        }
        onClose={() => !busy && setRestoreTarget(null)}
        maxWidth="max-w-lg"
      >
        {restoreTarget && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[var(--text-primary)]">
                {isVi ? "Trạng thái kiểm tra SHA-256 & SQLite" : "Archive Check"}
              </span>
              <Badge tone={restoreTarget.verify.ok ? "saved" : "danger"}>
                {restoreTarget.verify.ok
                  ? isVi
                    ? "HỢP LỆ & AN TOÀN"
                    : "VERIFIED SAFE"
                  : isVi
                    ? "KHÔNG HỢP LỆ"
                    : "FAILED"}
              </Badge>
            </div>

            {restoreTarget.verify.manifest && (
              <div className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
                <div>
                  Vault: <strong>{restoreTarget.verify.manifest.vaultName}</strong>{" "}
                  (Schema v{restoreTarget.verify.manifest.schemaVersion})
                </div>
                <div>
                  {isVi ? "Thời điểm sao lưu:" : "Created:"}{" "}
                  {formatDateTime(
                    restoreTarget.verify.manifest.createdAt,
                    locale
                  )}
                </div>
                <div>
                  {isVi ? "Dữ liệu trong gói:" : "Contents:"}{" "}
                  {restoreTarget.verify.manifest.counts.projects} projects,{" "}
                  {restoreTarget.verify.manifest.counts.screenplays} screenplays,{" "}
                  {restoreTarget.verify.manifest.counts.characters} characters,{" "}
                  {restoreTarget.verify.verifiedAssetsCount} assets
                </div>
              </div>
            )}

            {!restoreTarget.verify.ok && (
              <div
                className="rounded-md border p-3 text-xs"
                style={{
                  borderColor: "var(--status-danger)",
                  backgroundColor: "var(--status-danger-bg)",
                  color: "var(--status-danger)",
                }}
              >
                <div className="font-semibold">
                  {isVi
                    ? "Không thể khôi phục từ gói sao lưu bị lỗi hoặc đã bị chỉnh sửa:"
                    : "Cannot restore from a corrupted or tampered backup:"}
                </div>
                <ul className="mt-1 list-disc pl-4">
                  {restoreTarget.verify.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {restoreTarget.verify.ok && (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {isVi
                  ? "Trước khi thay thế dữ liệu hiện tại, Script Studio sẽ tự động tạo thêm một bản sao lưu an toàn (pre_restore) từ Vault đang mở để bạn có thể quay lại bất cứ lúc nào."
                  : "Before replacing live data, Script Studio will automatically create a pre_restore safety backup of the current Vault so you can revert anytime."}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setRestoreTarget(null)}
              >
                {isVi ? "Hủy" : "Cancel"}
              </Button>
              <Button
                variant="danger"
                disabled={busy || !restoreTarget.verify.ok}
                onClick={() => void handleConfirmRestore()}
              >
                {busy
                  ? isVi
                    ? "Đang khôi phục..."
                    : "Restoring..."
                  : isVi
                    ? "Khôi phục Vault này"
                    : "Restore This Backup"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete backup confirmation */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={isVi ? "Xóa bản sao lưu" : "Delete Backup"}
        message={
          pendingDelete
            ? isVi
              ? `Xóa vĩnh viễn bản sao lưu "${pendingDelete.fileName}" khỏi thư mục backups/?`
              : `Permanently delete backup "${pendingDelete.fileName}" from backups/?`
            : ""
        }
        confirmLabel={isVi ? "Xóa" : "Delete"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        busy={busy}
        onConfirm={() => void handleDeleteBackup()}
        onCancel={() => !busy && setPendingDelete(null)}
      />
    </div>
  );
}
