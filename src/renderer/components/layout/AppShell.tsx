import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Archive,
  Clapperboard,
  FileText,
  FolderKanban,
  FolderSync,
  Languages,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { BRAND_CONFIG } from "@shared/config/brand";
import type { Dictionary } from "@shared/i18n";
import { desktopApi } from "@renderer/api/client";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";
import { useI18n } from "@renderer/providers/I18nProvider";
import { useTheme } from "@renderer/providers/ThemeProvider";

function getBasename(targetPath: string | null | undefined): string {
  if (!targetPath) return "Local Vault";
  const parts = targetPath.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? targetPath;
}

export function AppShell({
  pageTitle,
  pageSubtitle,
  headerActions,
  contextPanelTitle,
  contextPanel,
  children,
}: {
  pageTitle?: string;
  pageSubtitle?: string;
  headerActions?: React.ReactNode;
  contextPanelTitle?: string;
  contextPanel?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { dict, locale, setLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { config, updatePreferences } = useAppConfig();
  const location = useLocation();
  const navigate = useNavigate();

  const pathname = location.pathname;
  const sidebarCollapsed = config?.sidebarCollapsed ?? false;
  const [contextOpen, setContextOpen] = useState(Boolean(contextPanel));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const vaultName = getBasename(config?.activeVaultPath ?? config?.defaultVaultPath);

  useEffect(() => {
    const unsubscribe = desktopApi.app.onMenuCommand((command) => {
      if (command.type === "navigate") {
        navigate(command.path);
      } else if (command.type === "toggle-sidebar") {
        void updatePreferences({ sidebarCollapsed: !sidebarCollapsed });
      } else if (command.type === "toggle-theme") {
        void toggleTheme();
      } else if (command.type === "toggle-locale") {
        void setLocale(locale === "vi" ? "en" : "vi");
      }
    });
    return unsubscribe;
  }, [navigate, updatePreferences, sidebarCollapsed, toggleTheme, setLocale, locale]);

  const navItems: Array<{
    to: string;
    label: keyof Dictionary["nav"];
    icon: React.ReactNode;
  }> = [
    {
      to: "/dashboard",
      label: "dashboard",
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    },
    {
      to: "/projects",
      label: "projects",
      icon: <FolderKanban className="h-4 w-4 shrink-0" />,
    },
    {
      to: "/ideas",
      label: "ideaBank",
      icon: <Lightbulb className="h-4 w-4 shrink-0" />,
    },
    {
      to: "/documents",
      label: "documents",
      icon: <FileText className="h-4 w-4 shrink-0" />,
    },
    {
      to: "/search",
      label: "search",
      icon: <Search className="h-4 w-4 shrink-0" />,
    },
    {
      to: "/archive",
      label: "archive",
      icon: <Archive className="h-4 w-4 shrink-0" />,
    },
    {
      to: "/settings",
      label: "settings",
      icon: <Settings className="h-4 w-4 shrink-0" />,
    },
  ];

  function isActiveRoute(to: string) {
    if (to === "/dashboard") return pathname === "/dashboard";
    return pathname === to || pathname.startsWith(`${to}/`);
  }

  function handleToggleSidebar() {
    void updatePreferences({ sidebarCollapsed: !sidebarCollapsed });
  }

  const sidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-13 items-center justify-between border-b border-[var(--border-subtle)] px-3">
          <Link
            to="/dashboard"
            className="flex items-center gap-2 overflow-hidden"
            onClick={() => setMobileNavOpen(false)}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]">
              <Clapperboard className="h-3.5 w-3.5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  {BRAND_CONFIG.productName}
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  {vaultName}
                </div>
              </div>
            )}
          </Link>
        </div>

        <div className="p-2.5">
          <Link
            to="/projects/new"
            onClick={() => setMobileNavOpen(false)}
            className={`flex items-center justify-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-2.5 py-2 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] ${
              collapsed ? "px-0" : ""
            }`}
            title={dict.nav.newProject}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>{dict.nav.newProject}</span>}
          </Link>
        </div>

        <nav className="space-y-0.5 px-2">
          {navItems.map((item) => {
            const active = isActiveRoute(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                title={dict.nav[item.label]}
                className={`flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-sm transition-colors ${
                  active
                    ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] font-medium text-[var(--text-primary)]"
                    : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                } ${collapsed ? "justify-center px-0" : ""}`}
              >
                {item.icon}
                {!collapsed && (
                  <span className="truncate">{dict.nav[item.label]}</span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[var(--border-subtle)] p-2.5">
        {!collapsed && (
          <div className="mb-2 px-1.5">
            <div className="truncate text-xs font-medium text-[var(--text-primary)]">
              {locale === "vi" ? "Kho dữ liệu cục bộ" : "Local Vault"}
            </div>
            <div
              className="truncate text-[11px] text-[var(--text-muted)]"
              title={config?.activeVaultPath ?? config?.defaultVaultPath ?? ""}
            >
              {config?.activeVaultPath ?? config?.defaultVaultPath ?? "..."}
            </div>
          </div>
        )}
        <Link
          to="/vault-setup"
          onClick={() => setMobileNavOpen(false)}
          title={locale === "vi" ? "Đổi thư mục Vault" : "Switch Vault"}
          className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] ${
            collapsed ? "justify-center px-0" : ""
          }`}
        >
          <FolderSync className="h-3.5 w-3.5 shrink-0" />
          {!collapsed && (
            <span>
              {locale === "vi" ? "Đổi thư mục Vault" : "Switch Vault"}
            </span>
          )}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-all duration-150 md:block ${
          sidebarCollapsed ? "w-14" : "w-60"
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(sidebarCollapsed)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-2.5 top-3 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
              aria-label={dict.common.close}
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Center Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-13 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="cursor-pointer rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] md:hidden"
              aria-label={dict.common.menu}
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleSidebar}
              className="hidden cursor-pointer rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] md:inline-flex"
              title={
                sidebarCollapsed
                  ? dict.common.expandSidebar
                  : dict.common.collapseSidebar
              }
              aria-label={
                sidebarCollapsed
                  ? dict.common.expandSidebar
                  : dict.common.collapseSidebar
              }
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
            {pageTitle && (
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {pageTitle}
                </h1>
                {pageSubtitle && (
                  <p className="hidden truncate text-[11px] text-[var(--text-muted)] sm:block">
                    {pageSubtitle}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {headerActions}

            <button
              type="button"
              onClick={() => void setLocale(locale === "vi" ? "en" : "vi")}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
              title={dict.common.languageLabel}
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{locale === "vi" ? "VI" : "EN"}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleTheme()}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
              title={
                theme === "light"
                  ? dict.common.themeDark
                  : dict.common.themeLight
              }
              aria-label={
                theme === "light"
                  ? dict.common.themeDark
                  : dict.common.themeLight
              }
            >
              {theme === "light" ? (
                <Moon className="h-3.5 w-3.5" />
              ) : (
                <Sun className="h-3.5 w-3.5" />
              )}
            </button>

            {contextPanel && (
              <button
                type="button"
                onClick={() => setContextOpen((v) => !v)}
                className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] lg:inline-flex"
                title={dict.common.toggleContextPanel}
                aria-label={dict.common.toggleContextPanel}
              >
                {contextOpen ? (
                  <PanelRightClose className="h-3.5 w-3.5" />
                ) : (
                  <PanelRightOpen className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </header>

        {/* Workspace Content + Optional Context Panel */}
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>

          {contextPanel && contextOpen && (
            <aside className="hidden w-80 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:block">
              <div className="sticky top-13 max-h-[calc(100vh-3.25rem)] overflow-y-auto p-4">
                <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {contextPanelTitle || dict.nav.contextPanel}
                  </span>
                </div>
                {contextPanel}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
