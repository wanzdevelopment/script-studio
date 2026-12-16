"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  Clapperboard,
  FileText,
  FolderKanban,
  Languages,
  LayoutDashboard,
  Lightbulb,
  LogOut,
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
import { useI18n } from "@/components/providers/I18nProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { BRAND_CONFIG } from "@/config/brand";
import type { Dictionary } from "@/i18n";

export interface AppShellUser {
  id: string;
  email: string;
  displayName: string;
  uiLanguage: string;
  theme: string;
}

export interface AppShellWorkspace {
  id: string;
  name: string;
}

export function AppShell({
  user,
  workspace,
  pageTitle,
  pageSubtitle,
  headerActions,
  contextPanelTitle,
  contextPanel,
  children,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
  pageTitle?: string;
  pageSubtitle?: string;
  headerActions?: React.ReactNode;
  contextPanelTitle?: string;
  contextPanel?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { dict, locale, setLocale } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [contextOpen, setContextOpen] = useState(Boolean(contextPanel));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navItems: Array<{
    href: string;
    label: keyof Dictionary["nav"];
    icon: React.ReactNode;
  }> = [
    {
      href: "/dashboard",
      label: "dashboard",
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
    },
    {
      href: "/projects",
      label: "projects",
      icon: <FolderKanban className="h-4 w-4 shrink-0" />,
    },
    {
      href: "/ideas",
      label: "ideaBank",
      icon: <Lightbulb className="h-4 w-4 shrink-0" />,
    },
    {
      href: "/documents",
      label: "documents",
      icon: <FileText className="h-4 w-4 shrink-0" />,
    },
    {
      href: "/search",
      label: "search",
      icon: <Search className="h-4 w-4 shrink-0" />,
    },
    {
      href: "/archive",
      label: "archive",
      icon: <Archive className="h-4 w-4 shrink-0" />,
    },
    {
      href: "/settings",
      label: "settings",
      icon: <Settings className="h-4 w-4 shrink-0" />,
    },
  ];

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function isActiveRoute(href: string) {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-13 items-center justify-between border-b border-[var(--border-subtle)] px-3">
          <Link
            href="/dashboard"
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
                  {workspace.name}
                </div>
              </div>
            )}
          </Link>
        </div>

        <div className="p-2.5">
          <Link
            href="/projects/new"
            onClick={() => setMobileNavOpen(false)}
            className={`flex items-center justify-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-2.5 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors ${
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
            const active = isActiveRoute(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                title={dict.nav[item.label]}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                  active
                    ? "bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] border border-[var(--border-subtle)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] border border-transparent"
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
              {user.displayName}
            </div>
            <div className="truncate text-[11px] text-[var(--text-muted)]">
              {user.email}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          title={dict.common.signOut}
          className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer ${
            collapsed ? "justify-center px-0" : ""
          }`}
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          {!collapsed && <span>{dict.common.signOut}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden md:block shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-all duration-150 ${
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
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] md:hidden cursor-pointer"
              aria-label={dict.common.menu}
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="hidden rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] md:inline-flex cursor-pointer"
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
              onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title={dict.common.languageLabel}
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{locale === "vi" ? "VI" : "EN"}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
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
                className="hidden h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] lg:inline-flex cursor-pointer"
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
