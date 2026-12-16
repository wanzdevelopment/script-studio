import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Archive, FileText, Plus, Search, Trash2 } from "lucide-react";
import type { DocumentListItemDto } from "@shared/contracts/document.contract";
import type { ProjectListItemDto } from "@shared/contracts/project.contract";
import { DOCUMENT_TYPES, type DocumentType } from "@shared/domain/enums";
import { countWords, formatDateShort } from "@shared/utils/format";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { EmptyState } from "@renderer/components/ui/EmptyState";
import {
  FieldLabel,
  SelectInput,
  TextInput,
} from "@renderer/components/ui/FormFields";
import { ConfirmDialog, Modal } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function DocumentsListPage() {
  const { dict, locale } = useI18n();
  const navigate = useNavigate();

  const [docs, setDocs] = useState<DocumentListItemDto[]>([]);
  const [projects, setProjects] = useState<ProjectListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [projectId, setProjectId] = useState("all");
  const [docType, setDocType] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<DocumentType>("synopsis");
  const [newProjectId, setNewProjectId] = useState<string>("");

  const [trashTarget, setTrashTarget] = useState<DocumentListItemDto | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docList, projList] = await Promise.all([
        desktopApi.documents.list({
          q: q || undefined,
          projectId,
          docType,
          archived: false,
        }),
        desktopApi.projects.list({ archived: false }),
      ]);
      setDocs(docList);
      setProjects(projList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [q, projectId, docType]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusy(true);
    try {
      const created = await desktopApi.documents.create({
        title: newTitle.trim(),
        docType: newType,
        projectId: newProjectId || null,
      });
      setCreateOpen(false);
      setNewTitle("");
      navigate(`/documents/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleArchive(id: string) {
    setBusy(true);
    try {
      await desktopApi.documents.update({ id, isArchived: true });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmTrash() {
    if (!trashTarget) return;
    setBusy(true);
    try {
      await desktopApi.documents.delete(trashTarget.id, false);
      setTrashTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      pageTitle={dict.documents.title}
      pageSubtitle={dict.documents.subtitle}
      headerActions={
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          {dict.documents.newDocument}
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <TextInput
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={dict.documents.searchPlaceholder}
              className="pl-8"
            />
          </div>

          <div className="w-48">
            <SelectInput
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="all">{dict.documents.filterByProject}</option>
              <option value="unassigned">{dict.documents.standalone}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </SelectInput>
          </div>

          <div className="w-48">
            <SelectInput
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              <option value="all">{dict.documents.filterByType}</option>
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {dict.documents.types[t]}
                </option>
              ))}
            </SelectInput>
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
        ) : docs.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={dict.documents.emptyTitle}
            description={dict.documents.emptyDesc}
            action={
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                {dict.documents.newDocument}
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/documents/${doc.id}`}
                      className="truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                    >
                      {doc.title}
                    </Link>
                    <Badge tone="accent">
                      {dict.documents.types[
                        doc.docType as keyof typeof dict.documents.types
                      ] ?? doc.docType}
                    </Badge>
                    <Badge tone="neutral">v{doc.currentRevision}</Badge>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>
                      {doc.projectTitle ?? dict.documents.standalone}
                    </span>
                    <span>·</span>
                    <span>
                      {countWords(doc.content)} {dict.documents.wordCount}
                    </span>
                    <span>·</span>
                    <span>{formatDateShort(doc.updatedAt, locale)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Link to={`/documents/${doc.id}`}>
                    <Button size="sm" variant="secondary">
                      {dict.common.open}
                    </Button>
                  </Link>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleArchive(doc.id)}
                  >
                    <Archive className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setTrashTarget(doc)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={createOpen}
        title={dict.documents.newDocument}
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div>
            <FieldLabel required>{dict.documents.docTitle}</FieldLabel>
            <TextInput
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={dict.documents.docTitlePlaceholder}
              required
            />
          </div>
          <div>
            <FieldLabel>{dict.documents.docType}</FieldLabel>
            <SelectInput
              value={newType}
              onChange={(e) => setNewType(e.target.value as DocumentType)}
            >
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {dict.documents.types[t]}
                </option>
              ))}
            </SelectInput>
          </div>
          <div>
            <FieldLabel>{dict.documents.linkedProject}</FieldLabel>
            <SelectInput
              value={newProjectId}
              onChange={(e) => setNewProjectId(e.target.value)}
            >
              <option value="">{dict.documents.standalone}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </SelectInput>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              {dict.common.cancel}
            </Button>
            <Button type="submit" disabled={busy || !newTitle.trim()}>
              {dict.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(trashTarget)}
        title={dict.documents.confirmTrashTitle}
        message={dict.documents.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={busy}
        onConfirm={() => void handleConfirmTrash()}
        onCancel={() => setTrashTarget(null)}
      />
    </AppShell>
  );
}
