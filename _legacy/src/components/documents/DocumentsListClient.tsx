"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, FileText, Paperclip, Plus, Search, Trash2 } from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/FormFields";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import type { Dictionary } from "@/i18n";
import { DOCUMENT_TYPES } from "@/lib/domain/enums";
import { formatDateTime } from "@/lib/format";

interface DocumentListItem {
  id: string;
  title: string;
  docType: string;
  currentRevision: number;
  updatedAt: string;
  project: { id: string; title: string } | null;
  _count: { versions: number; attachments: number };
}

export function DocumentsListClient({
  user,
  workspace,
  projects,
}: {
  user: AppShellUser;
  workspace: AppShellWorkspace;
  projects: Array<{ id: string; title: string }>;
}) {
  const { dict, locale } = useI18n();
  const router = useRouter();

  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDocType, setNewDocType] = useState("treatment");
  const [newProjectId, setNewProjectId] = useState("");
  const [creating, setCreating] = useState(false);

  const [confirmTrash, setConfirmTrash] = useState<DocumentListItem | null>(
    null
  );
  const [actionBusy, setActionBusy] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (projectFilter !== "all") params.set("projectId", projectFilter);
      if (typeFilter !== "all") params.set("docType", typeFilter);

      const res = await fetch(`/api/documents?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
      }
    } finally {
      setLoading(false);
    }
  }, [query, projectFilter, typeFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadDocuments();
    }, 180);
    return () => clearTimeout(t);
  }, [loadDocuments]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          docType: newDocType,
          projectId: newProjectId || null,
          content: "",
        }),
      });
      if (res.ok) {
        const { document } = await res.json();
        setCreateOpen(false);
        router.push(`/documents/${document.id}`);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleArchiveDoc(doc: DocumentListItem) {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: true }),
      });
      if (res.ok) {
        await loadDocuments();
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleTrashDoc() {
    if (!confirmTrash) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/documents/${confirmTrash.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConfirmTrash(null);
        await loadDocuments();
      }
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={dict.documents.title}
      pageSubtitle={dict.documents.subtitle}
      headerActions={
        <Button
          variant="primary"
          size="sm"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="h-3.5 w-3.5" />
          {dict.documents.newDocument}
        </Button>
      }
    >
      {/* Filters */}
      <div className="mb-5 grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.documents.searchPlaceholder}
            className="h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <Select
            aria-label={dict.documents.filterByProject}
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="all">
              {dict.documents.filterByProject}: {dict.common.all}
            </option>
            <option value="standalone">{dict.documents.standalone}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
        </div>
        <div className="md:col-span-3">
          <Select
            aria-label={dict.documents.filterByType}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">
              {dict.documents.filterByType}: {dict.common.all}
            </option>
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {dict.documents.types[dt]}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-8 w-8" />}
          title={dict.documents.emptyTitle}
          description={dict.documents.emptyDesc}
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              {dict.documents.newDocument}
            </Button>
          }
        />
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {documents.map((doc) => {
            const typeLabel =
              dict.documents.types[
                doc.docType as keyof Dictionary["documents"]["types"]
              ] || doc.docType;

            return (
              <div
                key={doc.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/documents/${doc.id}`}
                      className="truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                    >
                      {doc.title}
                    </Link>
                    <Badge>{typeLabel}</Badge>
                    <Badge tone="accent">v{doc.currentRevision}</Badge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                    <span>
                      {doc.project
                        ? doc.project.title
                        : dict.documents.standalone}
                    </span>
                    {doc._count.attachments > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="h-3 w-3" />
                        {doc._count.attachments}
                      </span>
                    )}
                    <span>{formatDateTime(doc.updatedAt, locale)}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Link href={`/documents/${doc.id}`}>
                    <Button variant="secondary" size="sm">
                      {dict.common.open}
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    title={dict.common.archive}
                    disabled={actionBusy}
                    onClick={() => handleArchiveDoc(doc)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    title={dict.common.delete}
                    onClick={() => setConfirmTrash(doc)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        title={dict.documents.newDocument}
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label={dict.documents.docTitle}
            required
            placeholder={dict.documents.docTitlePlaceholder}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <Select
            label={dict.documents.docType}
            value={newDocType}
            onChange={(e) => setNewDocType(e.target.value)}
          >
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {dict.documents.types[dt]}
              </option>
            ))}
          </Select>
          <Select
            label={`${dict.documents.linkedProject} (${dict.common.optional})`}
            value={newProjectId}
            onChange={(e) => setNewProjectId(e.target.value)}
          >
            <option value="">{dict.documents.standalone}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? dict.common.saving : dict.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTrash)}
        title={dict.documents.confirmTrashTitle}
        message={dict.documents.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={actionBusy}
        onConfirm={handleTrashDoc}
        onCancel={() => setConfirmTrash(null)}
      />
    </AppShell>
  );
}
