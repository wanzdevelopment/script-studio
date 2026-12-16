import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Archive,
  Copy,
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { ProjectListItemDto } from "@shared/contracts/project.contract";
import { PROJECT_STATUSES, PROJECT_TYPES } from "@shared/domain/enums";
import { formatDateShort } from "@shared/utils/format";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { EmptyState } from "@renderer/components/ui/EmptyState";
import { SelectInput, TextInput } from "@renderer/components/ui/FormFields";
import { ConfirmDialog } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ProjectsListPage() {
  const { dict, locale } = useI18n();
  const navigate = useNavigate();

  const [projects, setProjects] = useState<ProjectListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [projectType, setProjectType] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState<"updated_desc" | "created_desc" | "title_asc">(
    "updated_desc"
  );
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [trashTarget, setTrashTarget] = useState<ProjectListItemDto | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const list = await desktopApi.projects.list({
        q: q || undefined,
        projectType,
        status,
        sort,
        archived: false,
      });
      setProjects(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [q, projectType, status, sort]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProjects();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadProjects]);

  async function handleDuplicate(id: string) {
    setBusyId(id);
    try {
      const copy = await desktopApi.projects.duplicate(id);
      navigate(`/projects/${copy.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleArchive(id: string) {
    setBusyId(id);
    try {
      await desktopApi.projects.archive(id, true);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmTrash() {
    if (!trashTarget) return;
    setBusyId(trashTarget.id);
    try {
      await desktopApi.projects.delete(trashTarget.id, false);
      setTrashTarget(null);
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell
      pageTitle={dict.projects.title}
      pageSubtitle={dict.projects.subtitle}
      headerActions={
        <Link to="/projects/new">
          <Button size="sm">
            <Plus className="h-3.5 w-3.5" />
            {dict.nav.newProject}
          </Button>
        </Link>
      }
    >
      <div className="space-y-5">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <TextInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={dict.projects.searchPlaceholder}
              className="pl-8"
            />
          </div>

          <div className="w-44">
            <SelectInput
              value={projectType}
              onChange={(e) => setProjectType(e.target.value)}
            >
              <option value="all">{dict.projects.filterByType}</option>
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {dict.projects.types[t]}
                </option>
              ))}
            </SelectInput>
          </div>

          <div className="w-40">
            <SelectInput
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">{dict.projects.filterByStatus}</option>
              {PROJECT_STATUSES.filter((s) => s !== "archived").map((s) => (
                <option key={s} value={s}>
                  {dict.projects.statuses[s]}
                </option>
              ))}
            </SelectInput>
          </div>

          <div className="w-44">
            <SelectInput
              value={sort}
              onChange={(e) =>
                setSort(
                  e.target.value as "updated_desc" | "created_desc" | "title_asc"
                )
              }
            >
              <option value="updated_desc">{dict.projects.sortUpdatedDesc}</option>
              <option value="created_desc">{dict.projects.sortCreatedDesc}</option>
              <option value="title_asc">{dict.projects.sortTitleAsc}</option>
            </SelectInput>
          </div>

          <div className="flex items-center rounded-md border border-[var(--border-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              title={dict.projects.gridView}
              className={`cursor-pointer rounded p-1.5 ${
                viewMode === "grid"
                  ? "bg-[var(--bg-muted)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              title={dict.projects.listView}
              className={`cursor-pointer rounded p-1.5 ${
                viewMode === "list"
                  ? "bg-[var(--bg-muted)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {error && (
          <div
            className="rounded-lg border p-3 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            {dict.common.loading}
          </div>
        ) : projects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="h-6 w-6" />}
            title={dict.projects.emptyTitle}
            description={dict.projects.emptyDesc}
            action={
              <Link to="/projects/new">
                <Button size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  {dict.nav.newProject}
                </Button>
              </Link>
            }
          />
        ) : viewMode === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <div>
                  {p.coverAssetUrl && (
                    <img
                      src={p.coverAssetUrl}
                      alt={p.title}
                      className="mb-3 h-32 w-full rounded-lg border border-[var(--border-subtle)] object-cover"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="accent">
                      {dict.projects.types[
                        p.projectType as keyof typeof dict.projects.types
                      ] ?? p.projectType}
                    </Badge>
                    <Badge tone="neutral">
                      {dict.projects.statuses[
                        p.status as keyof typeof dict.projects.statuses
                      ] ?? p.status}
                    </Badge>
                  </div>
                  <Link
                    to={`/projects/${p.id}`}
                    className="mt-2.5 block text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                  >
                    {p.title}
                  </Link>
                  {p.genre && (
                    <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {p.genre}
                    </div>
                  )}
                  {(p.logline || p.shortDescription) && (
                    <p className="mt-2 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {p.logline || p.shortDescription}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatDateShort(p.updatedAt, locale)}
                  </span>
                  <div className="flex items-center gap-1">
                    <Link to={`/projects/${p.id}`}>
                      <Button size="sm" variant="secondary">
                        {dict.common.open}
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={dict.common.duplicate}
                      disabled={busyId === p.id}
                      onClick={() => void handleDuplicate(p.id)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={dict.common.archive}
                      disabled={busyId === p.id}
                      onClick={() => void handleArchive(p.id)}
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={dict.common.delete}
                      disabled={busyId === p.id}
                      onClick={() => setTrashTarget(p)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {projects.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/projects/${p.id}`}
                      className="truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                    >
                      {p.title}
                    </Link>
                    <Badge tone="accent">
                      {dict.projects.types[
                        p.projectType as keyof typeof dict.projects.types
                      ] ?? p.projectType}
                    </Badge>
                    <Badge tone="neutral">
                      {dict.projects.statuses[
                        p.status as keyof typeof dict.projects.statuses
                      ] ?? p.status}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {p._count.screenplays} screenplays · {p._count.documents} docs ·{" "}
                    {formatDateShort(p.updatedAt, locale)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Link to={`/projects/${p.id}`}>
                    <Button size="sm" variant="secondary">
                      {dict.common.open}
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === p.id}
                    onClick={() => void handleDuplicate(p.id)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === p.id}
                    onClick={() => void handleArchive(p.id)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === p.id}
                    onClick={() => setTrashTarget(p)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(trashTarget)}
        title={dict.projects.detail.confirmTrashTitle}
        message={dict.projects.detail.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={Boolean(busyId)}
        onConfirm={() => void handleConfirmTrash()}
        onCancel={() => setTrashTarget(null)}
      />
    </AppShell>
  );
}
