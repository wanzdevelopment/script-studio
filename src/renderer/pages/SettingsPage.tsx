import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  DatabaseBackup,
  FolderOpen,
  Languages,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import type {
  LegacyImportReport,
  VaultIntegrityReport,
} from "@shared/contracts/vault.contract";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { BackupRecoveryPanel } from "@renderer/components/settings/BackupRecoveryPanel";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";
import { useI18n } from "@renderer/providers/I18nProvider";
import { useTheme } from "@renderer/providers/ThemeProvider";

export function SettingsPage() {
  const { dict, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { config, updatePreferences, selectVaultDirectory, openVaultPath } =
    useAppConfig();
  const isVi = locale === "vi";

  const [integrityReport, setIntegrityReport] =
    useState<VaultIntegrityReport | null>(null);
  const [importReport, setImportReport] = useState<LegacyImportReport | null>(
    null
  );
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);

  async function handleChangeVault() {
    const selected = await selectVaultDirectory();
    if (selected) {
      await openVaultPath(selected);
      setIntegrityReport(null);
      setImportReport(null);
    }
  }

  async function handleVerifyIntegrity() {
    setVaultBusy(true);
    setVaultError(null);
    try {
      const report = await desktopApi.vault.verifyIntegrity();
      setIntegrityReport(report);
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : String(err));
    } finally {
      setVaultBusy(false);
    }
  }

  async function handleImportLegacyDb() {
    setVaultError(null);
    const picked = await desktopApi.vault.selectLegacyDb();
    if (picked.canceled || !picked.selectedPath) return;

    setVaultBusy(true);
    try {
      const report = await desktopApi.vault.importLegacyDb({
        legacyDbPath: picked.selectedPath,
        legacyStorageDir: picked.detectedStorageDir ?? undefined,
      });
      setImportReport(report);
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : String(err));
    } finally {
      setVaultBusy(false);
    }
  }

  return (
    <AppShell
      pageTitle={dict.nav.settings}
      pageSubtitle={
        isVi
          ? "Tùy chỉnh giao diện, ngôn ngữ và quản lý Vault SQLite cục bộ"
          : "Customize UI preferences, language, and local SQLite Vault"
      }
    >
      <div className="space-y-6">
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {isVi ? "Ngôn ngữ & Giao diện" : "Language & Appearance"}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <Languages className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{dict.common.languageLabel}</span>
              </div>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant={locale === "vi" ? "primary" : "secondary"}
                  onClick={() => void setLocale("vi")}
                >
                  Tiếng Việt (VI)
                </Button>
                <Button
                  size="sm"
                  variant={locale === "en" ? "primary" : "secondary"}
                  onClick={() => void setLocale("en")}
                >
                  English (EN)
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                {theme === "light" ? (
                  <Sun className="h-4 w-4 text-[var(--accent-primary)]" />
                ) : (
                  <Moon className="h-4 w-4 text-[var(--accent-primary)]" />
                )}
                <span>{isVi ? "Chế độ hiển thị" : "Theme"}</span>
              </div>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant={theme === "light" ? "primary" : "secondary"}
                  onClick={() => void setTheme("light")}
                >
                  {dict.common.themeLight}
                </Button>
                <Button
                  size="sm"
                  variant={theme === "dark" ? "primary" : "secondary"}
                  onClick={() => void setTheme("dark")}
                >
                  {dict.common.themeDark}
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                {isVi ? "Thu gọn thanh điều hướng trái" : "Collapse Left Sidebar"}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {isVi
                  ? "Tự động lưu trạng thái cho các lần mở ứng dụng tiếp theo."
                  : "Automatically persisted across app restarts."}
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                void updatePreferences({
                  sidebarCollapsed: !(config?.sidebarCollapsed ?? false),
                })
              }
            >
              {config?.sidebarCollapsed
                ? dict.common.expandSidebar
                : dict.common.collapseSidebar}
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {isVi ? "Thư mục Vault lưu trữ dữ liệu" : "Local Data Vault"}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {isVi
              ? "Toàn bộ database SQLite, file đính kèm và bản sao lưu của bạn nằm tại đây."
              : "All SQLite data, uploaded attachments, and backups reside in this folder."}
          </p>
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 sm:flex-row sm:items-center">
            <code className="break-all font-mono text-xs text-[var(--text-primary)]">
              {config?.activeVaultPath ?? config?.defaultVaultPath ?? "..."}
            </code>
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void handleChangeVault()}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {isVi ? "Chọn thư mục..." : "Browse..."}
              </Button>
              <Link to="/vault-setup">
                <Button size="sm" variant="ghost">
                  {isVi ? "Mở màn hình Vault" : "Vault Setup"}
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {isVi
              ? "Kiểm tra toàn vẹn & Nhập dữ liệu cũ"
              : "Vault Integrity & Legacy Import"}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {isVi
              ? "Kiểm định cấu trúc SQLite/khóa ngoại/tệp đính kèm hoặc nhập dữ liệu từ tệp prisma/dev.db của bản web cũ."
              : "Verify SQLite integrity, foreign keys, and attachments, or import data from a legacy prisma/dev.db file."}
          </p>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={vaultBusy}
              onClick={() => void handleVerifyIntegrity()}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isVi ? "Kiểm tra toàn vẹn Vault" : "Verify Vault Integrity"}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={vaultBusy}
              onClick={() => void handleImportLegacyDb()}
            >
              <DatabaseBackup className="h-3.5 w-3.5" />
              {isVi
                ? "Nhập từ prisma/dev.db cũ..."
                : "Import Legacy prisma/dev.db..."}
            </Button>
          </div>

          {vaultError && (
            <div
              className="mt-4 rounded-md border p-3 text-sm"
              style={{
                borderColor: "var(--status-danger)",
                backgroundColor: "var(--status-danger-bg)",
                color: "var(--status-danger)",
              }}
            >
              {vaultError}
            </div>
          )}

          {integrityReport && (
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">
                  {isVi ? "Kết quả kiểm tra toàn vẹn" : "Integrity Verification"}
                </span>
                <Badge tone={integrityReport.ok ? "saved" : "danger"}>
                  <CheckCircle2 className="h-3 w-3" />
                  {integrityReport.ok ? "OK" : "ERROR"}
                </Badge>
              </div>
              <div className="mt-2 space-y-1 font-mono text-[var(--text-secondary)]">
                <div>
                  SQLite integrity_check:{" "}
                  {integrityReport.integrityMessages.join(", ")}
                </div>
                <div>
                  Foreign key violations:{" "}
                  {integrityReport.foreignKeyViolationsCount}
                </div>
                <div>
                  Checked attachments: {integrityReport.checkedAttachments}{" "}
                  (missing: {integrityReport.missingAttachmentFiles.length},
                  orphaned: {integrityReport.orphanedAssetFiles.length})
                </div>
              </div>
            </div>
          )}

          {importReport && (
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">
                  {isVi ? "Báo cáo nhập dữ liệu cũ" : "Legacy Import Report"}
                </span>
                <Badge tone={importReport.integrityOk ? "saved" : "warning"}>
                  {importReport.totalImported}{" "}
                  {isVi ? "bản ghi đã nhập" : "rows imported"}
                </Badge>
              </div>
              <p className="mt-1 break-all font-mono text-[11px] text-[var(--text-muted)]">
                {importReport.legacyDbPath}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[var(--text-secondary)] sm:grid-cols-4">
                <div>projects: {importReport.importedCounts.projects ?? 0}</div>
                <div>
                  screenplays: {importReport.importedCounts.screenplays ?? 0}
                </div>
                <div>scenes: {importReport.importedCounts.scenes ?? 0}</div>
                <div>
                  elements: {importReport.importedCounts.scriptElements ?? 0}
                </div>
                <div>
                  characters: {importReport.importedCounts.characters ?? 0}
                </div>
                <div>documents: {importReport.importedCounts.documents ?? 0}</div>
                <div>assets copied: {importReport.copiedAssets}</div>
                <div>integrity: {importReport.integrityOk ? "OK" : "CHECK"}</div>
              </div>
            </div>
          )}
        </section>

        <BackupRecoveryPanel
          onVaultRestored={() => {
            setIntegrityReport(null);
            setImportReport(null);
          }}
        />
      </div>
    </AppShell>
  );
}
