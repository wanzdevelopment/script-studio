import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Clapperboard,
  FolderOpen,
  HardDrive,
  Languages,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { BRAND_CONFIG } from "@shared/config/brand";
import { Button } from "@renderer/components/ui/Button";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";
import { useI18n } from "@renderer/providers/I18nProvider";
import { useTheme } from "@renderer/providers/ThemeProvider";

export function VaultSetupPage() {
  const { config, selectVaultDirectory, openVaultPath } = useAppConfig();
  const { locale, setLocale, dict } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isVi = locale === "vi";

  async function handleChooseVault(targetPath: string) {
    setBusy(true);
    setError(null);
    try {
      await openVaultPath(targetPath);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleBrowseFolder() {
    setError(null);
    const selected = await selectVaultDirectory();
    if (!selected) return;
    await handleChooseVault(selected);
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-6 pt-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]">
            <Clapperboard className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">
            {BRAND_CONFIG.productName}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void setLocale(locale === "vi" ? "en" : "vi")}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <Languages className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "VI" : "EN"}</span>
          </button>
          <button
            type="button"
            onClick={() => void toggleTheme()}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            aria-label={
              theme === "light" ? dict.common.themeDark : dict.common.themeLight
            }
          >
            {theme === "light" ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            {isVi
              ? "Khởi tạo không gian làm việc cục bộ"
              : "Local Workspace Setup"}
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-[var(--text-primary)]">
            {isVi
              ? `Chọn thư mục Vault cho ${BRAND_CONFIG.productName}`
              : `Choose a Vault Folder for ${BRAND_CONFIG.productName}`}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {isVi
              ? "Toàn bộ cơ sở dữ liệu SQLite, kịch bản, hồ sơ nhân vật, tài liệu đính kèm và bản sao lưu sẽ được lưu trực tiếp trong thư mục này để bạn toàn quyền sở hữu, sao chép hoặc di chuyển giữa các máy."
              : "Your SQLite database, screenplays, character dossiers, attachments, and backups live directly inside this folder so you own and back up your work freely."}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              <div className="text-xs text-[var(--text-secondary)]">
                <div className="font-semibold text-[var(--text-primary)]">
                  {isVi ? "100% Local-first & Offline" : "100% Local-first & Offline"}
                </div>
                <div className="mt-0.5">
                  {isVi
                    ? "Không phụ thuộc máy chủ, không cloud bắt buộc."
                    : "No server dependency, no mandatory cloud."}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-saved)]" />
              <div className="text-xs text-[var(--text-secondary)]">
                <div className="font-semibold text-[var(--text-primary)]">
                  {isVi ? "Human-first · Zero-AI" : "Human-first · Zero-AI"}
                </div>
                <div className="mt-0.5">
                  {isVi
                    ? "Không tích hợp AI, dữ liệu sáng tác hoàn toàn riêng tư."
                    : "Zero AI integration; your writing stays strictly private."}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div
              className="mt-5 rounded-md border p-3 text-sm"
              style={{
                borderColor: "var(--status-danger)",
                backgroundColor: "var(--status-danger-bg)",
                color: "var(--status-danger)",
              }}
            >
              {error}
            </div>
          )}

          <div className="mt-6 space-y-4">
            {config?.defaultVaultPath && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {isVi ? "Thư mục mặc định đề xuất" : "Recommended Default Vault"}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-[var(--text-secondary)]">
                      {config.defaultVaultPath}
                    </p>
                  </div>
                  <Button
                    onClick={() => void handleChooseVault(config.defaultVaultPath)}
                    disabled={busy}
                  >
                    {isVi ? "Sử dụng thư mục này" : "Use Default Folder"}
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                onClick={() => void handleBrowseFolder()}
                disabled={busy}
              >
                <FolderOpen className="h-4 w-4" />
                {isVi
                  ? "Chọn hoặc tạo thư mục khác..."
                  : "Browse or Create Another Folder..."}
              </Button>
              {config?.activeVaultPath && (
                <Button
                  variant="ghost"
                  onClick={() => navigate("/dashboard")}
                  disabled={busy}
                >
                  {isVi ? "Quay lại Dashboard" : "Back to Dashboard"}
                </Button>
              )}
            </div>

            {config && config.recentVaultPaths.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {isVi ? "Các Vault đã mở gần đây" : "Recent Vaults"}
                </h2>
                <ul className="mt-2.5 space-y-2">
                  {config.recentVaultPaths.map((vaultPath) => (
                    <li
                      key={vaultPath}
                      className="flex items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <span className="truncate font-mono text-xs text-[var(--text-secondary)]">
                        {vaultPath}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleChooseVault(vaultPath)}
                        disabled={busy}
                      >
                        {dict.common.open}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
