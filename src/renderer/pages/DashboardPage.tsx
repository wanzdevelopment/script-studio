import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Clapperboard,
  Database,
  FileText,
  FolderKanban,
  FolderSync,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import type { DashboardSummaryDto } from "@shared/contracts/project.contract";
import type { VaultStatusResponse } from "@shared/contracts/vault.contract";
import { formatDateShort } from "@shared/utils/format";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { EmptyState } from "@renderer/components/ui/EmptyState";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";
import { useI18n } from "@renderer/providers/I18nProvider";

export function DashboardPage() {
  const { dict, locale } = useI18n();
  const { config } = useAppConfig();
  const isVi = locale === "vi";

  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [vault, setVault] = useState<VaultStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const vaultStatus = await desktopApi.vault.getStatus();
        if (!active) return;
        setVault(vaultStatus);

        if (vaultStatus.isOpen) {
          const dash = await desktopApi.dashboard.getSummary();
          if (!active) return;
          setSummary(dash);
        } else {
          setSummary(null);
        }
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [config?.activeVaultPath]);

  const projectTypeLabel = (type: string) =>
    dict.projects.types[type as keyof typeof dict.projects.types] ?? type;

  const projectStatusLabel = (status: string) =>
    dict.projects.statuses[status as keyof typeof dict.projects.statuses] ??
    status;

  const docTypeLabel = (docType: string) =>
    dict.documents.types[docType as keyof typeof dict.documents.types] ??
    docType;

  return (
    <AppShell
      pageTitle={dict.dashboard.title}
      pageSubtitle={dict.dashboard.subtitle}
      headerActions={
        <div className="flex items-center gap-2">
          <Link to="/documents">
            <Button size="sm" variant="secondary">
              <FileText className="h-3.5 w-3.5" />
              {dict.dashboard.newDocumentShortcut}
            </Button>
          </Link>
          <Link to="/projects/new">
            <Button size="sm">
              <Plus className="h-3.5 w-3.5" />
              {dict.dashboard.newProjectShortcut}
            </Button>
          </Link>
        </div>
      }
      contextPanelTitle={dict.dashboard.workspaceOverview}
      contextPanel={
        <div className="space-y-4 text-xs">
          <div>
            <div className="font-semibold text-[var(--text-primary)]">
              {isVi ? "Vault SQLite hiện tại" : "Active SQLite Vault"}
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-[var(--text-muted)]">
              {vault?.vaultPath ??
                config?.activeVaultPath ??
                config?.defaultVaultPath ??
                "..."}
            </p>
            {vault?.isOpen && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="saved">Schema v{vault.schemaVersion}</Badge>
                <Badge tone="neutral">{vault.workspaceName}</Badge>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {dict.dashboard.totalActiveProjects}
              </span>
              <span className="font-mono font-semibold">
                {summary?.totalActiveProjects ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {dict.dashboard.totalDocuments}
              </span>
              <span className="font-mono font-semibold">
                {summary?.totalActiveDocuments ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {isVi ? "Kịch bản" : "Screenplays"}
              </span>
              <span className="font-mono font-semibold">
                {summary?.totalScreenplays ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                {isVi ? "Cảnh" : "Scenes"}
              </span>
              <span className="font-mono font-semibold">
                {summary?.totalScenes ?? 0}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            <Link
              to="/search"
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{dict.nav.search}</span>
            </Link>
            <Link
              to="/vault-setup"
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <FolderSync className="h-3.5 w-3.5" />
              <span>{isVi ? "Đổi thư mục Vault" : "Switch Vault"}</span>
            </Link>
            <Link
              to="/settings"
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{dict.nav.settings}</span>
            </Link>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <div
            className="rounded-lg border p-4 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        {!loading && vault && !vault.isOpen && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  {isVi ? "Chưa chọn thư mục Vault" : "No Vault Selected"}
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {isVi
                    ? "Hãy chọn hoặc khởi tạo thư mục Vault cục bộ để bắt đầu làm việc với dự án và tài liệu."
                    : "Choose or create a local Vault folder to start managing your projects and documents."}
                </p>
              </div>
              <Link to="/vault-setup">
                <Button size="sm">
                  <Database className="h-3.5 w-3.5" />
                  {isVi ? "Thiết lập Vault" : "Setup Vault"}
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Stats row */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-xs text-[var(--text-muted)]">
              {dict.dashboard.activeProjects}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
              {summary?.totalActiveProjects ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-xs text-[var(--text-muted)]">
              {dict.dashboard.totalDocuments}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
              {summary?.totalActiveDocuments ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-xs text-[var(--text-muted)]">
              {isVi ? "Tổng kịch bản" : "Screenplays"}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
              {summary?.totalScreenplays ?? 0}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="text-xs text-[var(--text-muted)]">
              {isVi ? "Tổng cảnh" : "Total Scenes"}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[var(--text-primary)]">
              {summary?.totalScenes ?? 0}
            </div>
          </div>
        </section>

        {/* Recent Projects */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {dict.dashboard.recentProjects}
            </h2>
            <Link
              to="/projects"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              {dict.common.all} →
            </Link>
          </div>

          {loading ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-muted)]">
              {dict.common.loading}
            </div>
          ) : !summary || summary.recentProjects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban className="h-6 w-6" />}
              title={dict.dashboard.noProjectsYet}
              description={dict.dashboard.noProjectsHint}
              action={
                <Link to="/projects/new">
                  <Button size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    {dict.dashboard.newProjectShortcut}
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {summary.recentProjects.map((proj) => (
                <Link
                  key={proj.id}
                  to={`/projects/${proj.id}`}
                  className="group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-strong)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone="accent">
                        {projectTypeLabel(proj.projectType)}
                      </Badge>
                      <Badge tone="neutral">
                        {projectStatusLabel(proj.status)}
                      </Badge>
                    </div>
                    <h3 className="mt-2.5 text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                      {proj.title}
                    </h3>
                    {(proj.logline || proj.shortDescription) && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {proj.logline || proj.shortDescription}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                    <span className="flex items-center gap-1">
                      <Clapperboard className="h-3 w-3" />
                      {proj._count.screenplays} · {proj._count.documents} docs
                    </span>
                    <span>{formatDateShort(proj.updatedAt, locale)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent Documents */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {dict.dashboard.recentDocuments}
            </h2>
            <Link
              to="/documents"
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              {dict.common.all} →
            </Link>
          </div>

          {!summary || summary.recentDocuments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-muted)]">
              {dict.dashboard.noDocumentsYet}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {summary.recentDocuments.map((doc) => (
                <Link
                  key={doc.id}
                  to={`/documents/${doc.id}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--bg-canvas)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {doc.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>{docTypeLabel(doc.docType)}</span>
                      {doc.projectTitle && (
                        <>
                          <span>·</span>
                          <span className="truncate">{doc.projectTitle}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-[var(--text-muted)]">
                    {formatDateShort(doc.updatedAt, locale)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
