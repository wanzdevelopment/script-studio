import { Link } from "react-router-dom";
import { FolderOpen, Languages, Moon, Sun } from "lucide-react";
import { AppShell } from "@renderer/components/layout/AppShell";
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

  async function handleChangeVault() {
    const selected = await selectVaultDirectory();
    if (selected) {
      await openVaultPath(selected);
    }
  }

  return (
    <AppShell
      pageTitle={dict.nav.settings}
      pageSubtitle={
        isVi
          ? "Tùy chỉnh giao diện, ngôn ngữ và thư mục Vault cục bộ"
          : "Customize UI preferences, language, and local Vault folder"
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
              <Button size="sm" variant="secondary" onClick={() => void handleChangeVault()}>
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
      </div>
    </AppShell>
  );
}
