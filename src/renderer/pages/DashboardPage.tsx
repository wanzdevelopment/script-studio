import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FolderKanban,
  FolderSync,
  Plus,
  Settings,
  ShieldCheck,
} from "lucide-react";
import type {
  PingResponse,
  SecurityStatusResponse,
  SystemInfoResponse,
} from "@shared/contracts/system.contract";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";
import { useI18n } from "@renderer/providers/I18nProvider";

export function DashboardPage() {
  const { dict, locale } = useI18n();
  const { config } = useAppConfig();
  const isVi = locale === "vi";

  const [diag, setDiag] = useState<{
    ping: PingResponse | null;
    info: SystemInfoResponse | null;
    security: SecurityStatusResponse | null;
    error: string | null;
  }>({
    ping: null,
    info: null,
    security: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [ping, info, security] = await Promise.all([
          desktopApi.system.ping({ clientSentAt: Date.now() }),
          desktopApi.system.getInfo(),
          desktopApi.system.getSecurityStatus(),
        ]);
        if (!active) return;
        setDiag({ ping, info, security, error: null });
      } catch (err) {
        if (!active) return;
        setDiag((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : String(err),
        }));
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell
      pageTitle={dict.dashboard.title}
      pageSubtitle={dict.dashboard.subtitle}
      headerActions={
        <Link to="/projects/new">
          <Button size="sm">
            <Plus className="h-3.5 w-3.5" />
            {dict.nav.newProject}
          </Button>
        </Link>
      }
      contextPanelTitle={isVi ? "Thông tin Vault" : "Vault Context"}
      contextPanel={
        <div className="space-y-4 text-xs">
          <div>
            <div className="font-semibold text-[var(--text-primary)]">
              {isVi ? "Thư mục Vault hiện tại" : "Active Vault Path"}
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-[var(--text-muted)]">
              {config?.activeVaultPath ?? config?.defaultVaultPath ?? "..."}
            </p>
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <div className="font-semibold text-[var(--text-primary)]">
              {isVi ? "Phím tắt Desktop" : "Desktop Shortcuts"}
            </div>
            <ul className="mt-2 space-y-1.5 text-[var(--text-secondary)]">
              <li className="flex justify-between">
                <span>{dict.nav.dashboard}</span>
                <kbd className="font-mono text-[11px]">⌘/Ctrl+1</kbd>
              </li>
              <li className="flex justify-between">
                <span>{dict.nav.projects}</span>
                <kbd className="font-mono text-[11px]">⌘/Ctrl+2</kbd>
              </li>
              <li className="flex justify-between">
                <span>{dict.nav.search}</span>
                <kbd className="font-mono text-[11px]">⌘/Ctrl+K</kbd>
              </li>
              <li className="flex justify-between">
                <span>{dict.common.collapseSidebar}</span>
                <kbd className="font-mono text-[11px]">⌘/Ctrl+\</kbd>
              </li>
              <li className="flex justify-between">
                <span>{dict.common.themeDark}</span>
                <kbd className="font-mono text-[11px]">⌘/Ctrl+⇧+D</kbd>
              </li>
            </ul>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge tone="accent">Phase 2 · Desktop Application Shell</Badge>
              <h2 className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                {isVi
                  ? "Môi trường Desktop đã sẵn sàng"
                  : "Desktop Shell & Navigation Ready"}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {isVi
                  ? "Hệ thống điều hướng, giao diện Sáng/Tối, song ngữ VI/EN và Native Menu đã hoạt động. Bước tiếp theo (Phase 3) sẽ kích hoạt SQLite Vault & lưu trữ cục bộ."
                  : "Navigation, Light/Dark themes, VI/EN localization, and Native Menus are active. Next up (Phase 3) connects the SQLite Vault & local data repositories."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/projects">
                <Button variant="secondary" size="sm">
                  <FolderKanban className="h-3.5 w-3.5" />
                  {dict.nav.projects}
                </Button>
              </Link>
              <Link to="/vault-setup">
                <Button variant="secondary" size="sm">
                  <FolderSync className="h-3.5 w-3.5" />
                  {isVi ? "Đổi Vault" : "Switch Vault"}
                </Button>
              </Link>
              <Link to="/settings">
                <Button variant="secondary" size="sm">
                  <Settings className="h-3.5 w-3.5" />
                  {dict.nav.settings}
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {isVi ? "Trạng thái Runtime & SQLite" : "Runtime & SQLite Native"}
            </h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Platform / Arch</dt>
                <dd className="font-mono">
                  {diag.info ? `${diag.info.platform} (${diag.info.arch})` : "..."}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Electron / Node</dt>
                <dd className="font-mono">
                  {diag.info
                    ? `v${diag.info.electronVersion} / v${diag.info.nodeVersion}`
                    : "..."}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">better-sqlite3</dt>
                <dd className="font-mono">
                  {diag.info
                    ? diag.info.sqliteNativeReady
                      ? `SQLite ${diag.info.sqliteVersion}`
                      : diag.info.sqliteError
                    : "..."}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">Bundled Fonts</dt>
                <dd className="font-mono">
                  {diag.info ? `${diag.info.bundledFonts.length} TTF` : "..."}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {isVi ? "Bảo mật & Cô lập Sandbox" : "Security & Sandbox"}
              </h3>
              <ShieldCheck className="h-4 w-4 text-[var(--status-saved)]" />
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">contextIsolation</dt>
                <dd className="font-mono">
                  {String(diag.security?.contextIsolation ?? "...")}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">nodeIntegration</dt>
                <dd className="font-mono">
                  {String(diag.security?.nodeIntegration ?? "...")}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">sandbox</dt>
                <dd className="font-mono">
                  {String(diag.security?.sandbox ?? "...")}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-muted)]">IPC Ping</dt>
                <dd className="font-mono">
                  {diag.ping ? `pong (${diag.ping.roundTripHintMs ?? 0} ms)` : "..."}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {isVi
              ? "Kiểm tra hiển thị kịch bản tiếng Việt offline"
              : "Offline Screenplay Typography Preview"}
          </div>
          <p className="font-screenplay mt-3 text-sm leading-relaxed text-[var(--text-primary)]">
            NỘI. PHÒNG VIẾT KỊCH BẢN — ĐÊM: Tiếng Việt đầy đủ dấu (ă, â, đ, ê, ô, ơ, ư, ắ, ặ, ữ, ệ).
          </p>
        </section>
      </div>
    </AppShell>
  );
}
