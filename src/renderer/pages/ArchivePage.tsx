import { useCallback, useEffect, useState } from "react";
import { Archive, RotateCcw, Trash2 } from "lucide-react";
import type { ArchiveOverviewDto } from "@shared/contracts/document.contract";
import { formatDateShort } from "@shared/utils/format";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { EmptyState } from "@renderer/components/ui/EmptyState";
import { ConfirmDialog } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ArchivePage() {
  const { dict, locale } = useI18n();
  const [tab, setTab] = useState<"archived" | "trash">("archived");
  const [data, setData] = useState<ArchiveOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [purgeTarget, setPurgeTarget] = useState<{
    kind: "project" | "document";
    id: string;
    title: string;
  } | null>(null);

  const loadArchive = useCallback(async () => {
    setLoading(true);
    try {
      const overview = await desktopApi.archive.getOverview();
      setData(overview);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  async function handleRestoreProject(id: string) {
    setBusy(true);
    try {
      await desktopApi.projects.restore(id);
      await loadArchive();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreDocument(id: string) {
    setBusy(true);
    try {
      await desktopApi.documents.restore(id);
      await loadArchive();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmPurge() {
    if (!purgeTarget) return;
    setBusy(true);
    try {
      if (purgeTarget.kind === "project") {
        await desktopApi.projects.delete(purgeTarget.id, true);
      } else {
        await desktopApi.documents.delete(purgeTarget.id, true);
      }
      setPurgeTarget(null);
      await loadArchive();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      pageTitle={dict.archive.title}
      pageSubtitle={dict.archive.subtitle}
    >
      <div className="space-y-5">
        <div className="flex gap-2 border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setTab("archived")}
            className={`cursor-pointer border-b-2 px-3 py-2 text-sm font-medium ${
              tab === "archived"
                ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            {dict.archive.archivedTab}
          </button>
          <button
            type="button"
            onClick={() => setTab("trash")}
            className={`cursor-pointer border-b-2 px-3 py-2 text-sm font-medium ${
              tab === "trash"
                ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            {dict.archive.trashTab}
          </button>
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
        ) : !data ? null : tab === "archived" ? (
          data.archivedProjects.length === 0 &&
          data.archivedDocuments.length === 0 ? (
            <EmptyState
              icon={<Archive className="h-6 w-6" />}
              title={dict.archive.archivedTab}
              description={dict.archive.emptyArchived}
            />
          ) : (
            <div className="space-y-6">
              {data.archivedProjects.length > 0 && (
                <section className="space-y-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {dict.archive.archivedProjects}
                  </h2>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {data.archivedProjects.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div>
                          <div className="text-sm font-semibold">{p.title}</div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {dict.archive.archivedOn}{" "}
                            {formatDateShort(p.archivedAt ?? p.updatedAt, locale)}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void handleRestoreProject(p.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {dict.common.restore}
                        </Button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {data.archivedDocuments.length > 0 && (
                <section className="space-y-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {dict.archive.archivedDocuments}
                  </h2>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {data.archivedDocuments.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold">
                              {d.title}
                            </span>
                            <Badge tone="neutral">{d.docType}</Badge>
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {dict.archive.archivedOn}{" "}
                            {formatDateShort(d.archivedAt ?? d.updatedAt, locale)}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void handleRestoreDocument(d.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {dict.common.restore}
                        </Button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )
        ) : data.trashedProjects.length === 0 &&
          data.trashedDocuments.length === 0 ? (
          <EmptyState
            icon={<Trash2 className="h-6 w-6" />}
            title={dict.archive.trashTab}
            description={dict.archive.emptyTrash}
          />
        ) : (
          <div className="space-y-6">
            {data.trashedProjects.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {dict.archive.trashedProjects}
                </h2>
                <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {data.trashedProjects.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
                    >
                      <div>
                        <div className="text-sm font-semibold">{p.title}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {dict.archive.deletedOn}{" "}
                          {formatDateShort(p.deletedAt ?? p.updatedAt, locale)}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void handleRestoreProject(p.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {dict.common.restore}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          onClick={() =>
                            setPurgeTarget({
                              kind: "project",
                              id: p.id,
                              title: p.title,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {dict.common.permanentDelete}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {data.trashedDocuments.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {dict.archive.trashedDocuments}
                </h2>
                <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {data.trashedDocuments.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
                    >
                      <div>
                        <div className="text-sm font-semibold">{d.title}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {dict.archive.deletedOn}{" "}
                          {formatDateShort(d.deletedAt ?? d.updatedAt, locale)}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void handleRestoreDocument(d.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {dict.common.restore}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          onClick={() =>
                            setPurgeTarget({
                              kind: "document",
                              id: d.id,
                              title: d.title,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {dict.common.permanentDelete}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(purgeTarget)}
        title={dict.archive.confirmPermanentDeleteTitle}
        message={dict.archive.confirmPermanentDeleteMessage}
        confirmLabel={dict.common.permanentDelete}
        cancelLabel={dict.common.cancel}
        danger
        busy={busy}
        onConfirm={() => void handleConfirmPurge()}
        onCancel={() => setPurgeTarget(null)}
      />
    </AppShell>
  );
}
