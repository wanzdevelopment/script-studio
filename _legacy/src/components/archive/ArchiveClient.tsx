"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Archive, FileText, Film, RotateCcw, Trash2 } from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmDialog } from "@/components/ui/Modal";
import { formatDateTime } from "@/lib/format";

interface ArchivedProject {
  id: string;
  title: string;
  projectType: string;
  archivedAt: string | null;
  deletedAt: string | null;
}

interface ArchivedDocument {
  id: string;
  title: string;
  docType: string;
  archivedAt: string | null;
  deletedAt: string | null;
  project: { id: string; title: string } | null;
}

interface ArchivePayload {
  archivedProjects: ArchivedProject[];
  trashedProjects: ArchivedProject[];
  archivedDocuments: ArchivedDocument[];
  trashedDocuments: ArchivedDocument[];
}

export function ArchiveClient({
  user,
  workspace,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
}) {
  const { dict, locale } = useI18n();
  const [data, setData] = useState<ArchivePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"archived" | "trash">("archived");
  const [permTarget, setPermTarget] = useState<{
    kind: "project" | "document";
    id: string;
    title: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadArchive = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/archive");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadArchive();
  }, [loadArchive]);

  async function restoreItem(kind: "project" | "document", id: string) {
    setBusy(true);
    try {
      const url =
        kind === "project"
          ? `/api/projects/${id}/restore`
          : `/api/documents/${id}/restore`;
      const res = await fetch(url, { method: "POST" });
      if (res.ok) {
        await loadArchive();
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmPermanentDelete() {
    if (!permTarget) return;
    setBusy(true);
    try {
      const url =
        permTarget.kind === "project"
          ? `/api/projects/${permTarget.id}?permanent=true`
          : `/api/documents/${permTarget.id}?permanent=true`;
      const res = await fetch(url, { method: "DELETE" });
      if (res.ok) {
        setPermTarget(null);
        await loadArchive();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={dict.archive.title}
      pageSubtitle={dict.archive.subtitle}
    >
      <div className="mb-6 flex gap-1 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setTab("archived")}
          className={`border-b-2 px-4 py-2 text-sm font-medium cursor-pointer ${
            tab === "archived"
              ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
              : "border-transparent text-[var(--text-secondary)]"
          }`}
        >
          {dict.archive.archivedTab} (
          {(data?.archivedProjects.length || 0) +
            (data?.archivedDocuments.length || 0)}
          )
        </button>
        <button
          type="button"
          onClick={() => setTab("trash")}
          className={`border-b-2 px-4 py-2 text-sm font-medium cursor-pointer ${
            tab === "trash"
              ? "border-[var(--accent-primary)] text-[var(--text-primary)]"
              : "border-transparent text-[var(--text-secondary)]"
          }`}
        >
          {dict.archive.trashTab} (
          {(data?.trashedProjects.length || 0) +
            (data?.trashedDocuments.length || 0)}
          )
        </button>
      </div>

      {loading || !data ? (
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      ) : tab === "archived" ? (
        data.archivedProjects.length === 0 &&
        data.archivedDocuments.length === 0 ? (
          <EmptyState
            icon={<Archive className="h-8 w-8" />}
            title={dict.archive.emptyArchived}
          />
        ) : (
          <div className="space-y-6">
            {data.archivedProjects.length > 0 && (
              <section>
                <h2 className="mb-2.5 text-sm font-semibold text-[var(--text-primary)]">
                  {dict.archive.archivedProjects}
                </h2>
                <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {data.archivedProjects.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <Film className="h-4 w-4 text-[var(--text-muted)]" />
                        <div>
                          <div className="text-sm font-medium">{p.title}</div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {dict.archive.archivedOn}:{" "}
                            {formatDateTime(p.archivedAt, locale)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => restoreItem("project", p.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {dict.common.restore}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            setPermTarget({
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

            {data.archivedDocuments.length > 0 && (
              <section>
                <h2 className="mb-2.5 text-sm font-semibold text-[var(--text-primary)]">
                  {dict.archive.archivedDocuments}
                </h2>
                <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  {data.archivedDocuments.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-[var(--text-muted)]" />
                        <div>
                          <div className="text-sm font-medium">{d.title}</div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {d.project ? `${d.project.title} · ` : ""}
                            {dict.archive.archivedOn}:{" "}
                            {formatDateTime(d.archivedAt, locale)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => restoreItem("document", d.id)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {dict.common.restore}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            setPermTarget({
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
        )
      ) : data.trashedProjects.length === 0 &&
        data.trashedDocuments.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="h-8 w-8" />}
          title={dict.archive.emptyTrash}
        />
      ) : (
        <div className="space-y-6">
          {data.trashedProjects.length > 0 && (
            <section>
              <h2 className="mb-2.5 text-sm font-semibold text-[var(--text-primary)]">
                {dict.archive.trashedProjects}
              </h2>
              <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {data.trashedProjects.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{p.title}</span>
                        <Badge tone="danger">{dict.archive.trashTab}</Badge>
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {dict.archive.deletedOn}:{" "}
                        {formatDateTime(p.deletedAt, locale)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => restoreItem("project", p.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {dict.common.restore}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setPermTarget({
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
            <section>
              <h2 className="mb-2.5 text-sm font-semibold text-[var(--text-primary)]">
                {dict.archive.trashedDocuments}
              </h2>
              <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {data.trashedDocuments.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{d.title}</span>
                        <Badge tone="danger">{dict.archive.trashTab}</Badge>
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {d.project ? `${d.project.title} · ` : ""}
                        {dict.archive.deletedOn}:{" "}
                        {formatDateTime(d.deletedAt, locale)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => restoreItem("document", d.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {dict.common.restore}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setPermTarget({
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

      <ConfirmDialog
        open={Boolean(permTarget)}
        title={dict.archive.confirmPermanentDeleteTitle}
        message={`${permTarget?.title ?? ""} — ${dict.archive.confirmPermanentDeleteMessage}`}
        confirmLabel={dict.common.permanentDelete}
        cancelLabel={dict.common.cancel}
        danger
        busy={busy}
        onConfirm={confirmPermanentDelete}
        onCancel={() => setPermTarget(null)}
      />
    </AppShell>
  );
}
