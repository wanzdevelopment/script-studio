import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Database,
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
import type { VaultStatusResponse } from "@shared/contracts/vault.contract";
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
    vault: VaultStatusResponse | null;
    error: string | null;
  }>({
    ping: null,
    info: null,
    security: null,
    vault: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [ping, info, security, vault] = await Promise.all([
          desktopApi.system.ping({ clientSentAt: Date.now() }),
          desktopApi.system.getInfo(),
          desktopApi.system.getSecurityStatus(),
          desktopApi.vault.getStatus(),
        ]);
        if (!active) return;
        setDiag({ ping, info, security, vault, error: null });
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
  }, [config?.activeVaultPath]);

  const counts = diag.vault?.counts;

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
              {diag.vault?.vaultPath ??
                config?.activeVaultPath ??
                config?.defaultVaultPath ??
                "..."}
            </p>
            {diag.vault?.isOpen && (
              <div className="mt-2 space-y-1 text-[11px] text-[var(--text-secondary)]">
                <div>
                  Schema: <span className="font-mono">v{diag.vault.schemaVersion}</span>
                </div>
                <div>
                  Workspace: <span className="font-medium">{diag.vault.workspaceName}</span>
                </div>
              </div>
            )}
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
              <div className="flex items-center gap-2">
                <Badge tone="accent">Phase 3 · SQLite Vault Active</Badge>
                {diag.vault?.isOpen && (
                  <Badge tone="saved">
                    Schema v{diag.vault.schemaVersion} · WAL
                  </Badge>
                )}
              </div>
              <h2 className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                {isVi
                  ? "Vault SQLite cục bộ đã kết nối"
                  : "Local SQLite Vault Connected"}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {isVi
                  ? "Cơ sở dữ liệu 31 bảng, hệ thống migration và kho lưu trữ tệp đính kèm cục bộ đã sẵn sàng. Bạn có thể nhập dữ liệu từ prisma/dev.db cũ trong Settings."
                  : "The 31-table SQLite database, migration runner, and local asset storage are active. You can import legacy prisma/dev.db data from Settings."}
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

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: dict.nav.projects, value: counts?.projects ?? 0 },
              {
                label: isVi ? "Kịch bản" : "Screenplays",
                value: counts?.screenplays ?? 0,
              },
              { label: isVi ? "Cảnh" : "Scenes", value: counts?.scenes ?? 0 },
              {
                label: isVi ? "Nhân vật" : "Characters",
                value: counts?.characters ?? 0,
              },
              { label: dict.nav.documents, value: counts?.documents ?? 0 },
              { label: dict.nav.ideaBank, value: counts?.ideas ?? 0 },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
              >
                <div className="text-[11px] text-[var(--text-muted)]">
                  {stat.label}
                </div>
                <div className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)]">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {isVi ? "Trạng thái Runtime & SQLite" : "Runtime & SQLite Native"}
              </h3>
              <Database className="h-4 w-4 text-[var(--accent-primary)]" />
            </div>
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
                <dt className="text-[var(--text-muted)]">Vault ID</dt>
                <dd className="font-mono text-xs">
                  {diag.vault?.vaultId ?? (isVi ? "Chưa mở Vault" : "Not opened")}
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
