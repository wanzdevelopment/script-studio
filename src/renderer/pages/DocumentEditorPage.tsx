import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowLeft,
  History,
  Paperclip,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type { DocumentDetailDto } from "@shared/contracts/document.contract";
import type { ProjectListItemDto } from "@shared/contracts/project.contract";
import { DOCUMENT_TYPES, type DocumentType } from "@shared/domain/enums";
import { countWords, formatDateTime } from "@shared/utils/format";
import { desktopApi, readFileAsBase64 } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import {
  FieldLabel,
  SelectInput,
  TextArea,
  TextInput,
} from "@renderer/components/ui/FormFields";
import { ConfirmDialog } from "@renderer/components/ui/Modal";
import {
  SaveStatusBadge,
  type SaveState,
} from "@renderer/components/ui/SaveStatusBadge";
import { useI18n } from "@renderer/providers/I18nProvider";

export function DocumentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { dict, locale } = useI18n();

  const [doc, setDoc] = useState<DocumentDetailDto | null>(null);
  const [projects, setProjects] = useState<ProjectListItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState<DocumentType>("custom");
  const [projectId, setProjectId] = useState<string>("");
  const [content, setContent] = useState("");

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [versionLabel, setVersionLabel] = useState("");
  const [restoreVersionId, setRestoreVersionId] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirtyRef = useRef(false);

  const loadDocument = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [detail, projList] = await Promise.all([
        desktopApi.documents.get(id),
        desktopApi.projects.list({ archived: false }),
      ]);
      setDoc(detail);
      setProjects(projList);
      setTitle(detail.title);
      setDocType(detail.docType as DocumentType);
      setProjectId(detail.projectId ?? "");
      setContent(detail.content);
      setLastSavedAt(new Date(detail.updatedAt));
      setSaveState("saved");
      dirtyRef.current = false;
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDocument();
  }, [loadDocument]);

  const persistUpdate = useCallback(
    async (opts?: { createVersion?: boolean; versionLabel?: string }) => {
      if (!id || !title.trim()) return;
      setSaveState("saving");
      try {
        const updated = await desktopApi.documents.update({
          id,
          title: title.trim(),
          docType,
          projectId: projectId || null,
          content,
          createVersion: opts?.createVersion,
          versionLabel: opts?.versionLabel,
        });
        setDoc(updated);
        setLastSavedAt(new Date());
        setSaveState("saved");
        dirtyRef.current = false;
        setError(null);
      } catch (err) {
        setSaveState("error");
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [id, title, docType, projectId, content]
  );

  // Debounced autosave
  useEffect(() => {
    if (!dirtyRef.current || !doc) return;
    const timer = setTimeout(() => {
      void persistUpdate();
    }, 2000);
    return () => clearTimeout(timer);
  }, [title, docType, projectId, content, doc, persistUpdate]);

  function markDirty() {
    dirtyRef.current = true;
    setSaveState("unsaved");
  }

  async function handleSaveVersion() {
    setBusy(true);
    await persistUpdate({
      createVersion: true,
      versionLabel: versionLabel.trim() || undefined,
    });
    setVersionLabel("");
    setBusy(false);
  }

  async function handleConfirmRestoreVersion() {
    if (!doc || !restoreVersionId) return;
    setBusy(true);
    try {
      const updated = await desktopApi.documents.update({
        id: doc.id,
        restoreVersionId,
      });
      setDoc(updated);
      setContent(updated.content);
      setLastSavedAt(new Date());
      setSaveState("saved");
      dirtyRef.current = false;
      setRestoreVersionId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadAttachment(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !doc) return;
    setBusy(true);
    setError(null);
    try {
      const base64Data = await readFileAsBase64(file);
      await desktopApi.attachments.upload({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        base64Data,
        documentId: doc.id,
        projectId: doc.projectId,
      });
      await loadDocument();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    setBusy(true);
    try {
      await desktopApi.attachments.delete(attachmentId);
      await loadDocument();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleArchive() {
    if (!doc) return;
    setBusy(true);
    try {
      const updated = await desktopApi.documents.update({
        id: doc.id,
        isArchived: !doc.isArchived,
      });
      setDoc(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveToTrash() {
    if (!doc) return;
    setBusy(true);
    try {
      await desktopApi.documents.delete(doc.id, false);
      navigate("/documents");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <AppShell pageTitle={dict.common.loading}>
        <div className="p-8 text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      </AppShell>
    );
  }

  if (!doc) {
    return (
      <AppShell pageTitle={dict.errors.notFoundTitle}>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            {error ?? dict.errors.notFoundDesc}
          </p>
          <Link to="/documents" className="mt-4 inline-block">
            <Button size="sm">{dict.common.back}</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  const words = countWords(content);

  return (
    <AppShell
      pageTitle={title || doc.title}
      pageSubtitle={`${words} ${dict.documents.wordCount} · v${doc.currentRevision}`}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <SaveStatusBadge state={saveState} lastSavedAt={lastSavedAt} />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void persistUpdate()}
            disabled={busy}
          >
            <Save className="h-3.5 w-3.5" />
            {dict.common.save}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void handleToggleArchive()}
            disabled={busy}
          >
            <Archive className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setTrashOpen(true)}
            disabled={busy}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      }
      contextPanelTitle={dict.documents.versionHistory}
      contextPanel={
        <div className="space-y-6 text-xs">
          {/* Snapshot Creation */}
          <div className="space-y-2">
            <FieldLabel>{dict.documents.saveNewVersion}</FieldLabel>
            <TextInput
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder={dict.documents.versionNotePlaceholder}
            />
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              disabled={busy}
              onClick={() => void handleSaveVersion()}
            >
              <History className="h-3.5 w-3.5" />
              {dict.documents.saveNewVersion}
            </Button>
          </div>

          {/* Version History List */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <div className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {dict.documents.versionHistory} ({doc.versions.length})
            </div>
            <div className="space-y-2">
              {doc.versions.map((v) => (
                <div
                  key={v.id}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="neutral">v{v.versionNumber}</Badge>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setRestoreVersionId(v.id)}
                      title={dict.documents.restoreVersion}
                    >
                      <RotateCcw className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="mt-1 font-medium text-[var(--text-primary)]">
                    {v.label || `v${v.versionNumber}`}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {formatDateTime(v.createdAt, locale)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Attachments */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {dict.documents.attachments} ({doc.attachments.length})
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--bg-muted)]">
                <Upload className="h-3 w-3" />
                <span>{dict.common.upload}</span>
                <input
                  type="file"
                  accept="image/*,.pdf,.txt,.docx"
                  className="hidden"
                  onChange={(e) => void handleUploadAttachment(e)}
                />
              </label>
            </div>

            {doc.attachments.length === 0 ? (
              <p className="text-[var(--text-muted)]">
                {dict.documents.noAttachments}
              </p>
            ) : (
              <div className="space-y-2">
                {doc.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2"
                  >
                    {att.mimeType.startsWith("image/") && (
                      <img
                        src={att.assetUrl}
                        alt={att.fileName}
                        className="mb-2 max-h-32 w-full rounded object-cover"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Paperclip className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                        <span className="truncate font-medium">
                          {att.fileName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAttachment(att.id)}
                        className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                        title={dict.common.delete}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/documents">
            <Button size="sm" variant="ghost">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.common.back}
            </Button>
          </Link>
          <div className="text-xs text-[var(--text-muted)]">
            {words} {dict.documents.wordCount} · {content.length}{" "}
            {dict.documents.charCount}
          </div>
        </div>

        {error && (
          <div
            className="rounded-md border p-3 text-sm"
            style={{
              borderColor: "var(--status-danger)",
              backgroundColor: "var(--status-danger-bg)",
              color: "var(--status-danger)",
            }}
          >
            {error}
          </div>
        )}

        <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <TextInput
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              markDirty();
            }}
            placeholder={dict.documents.docTitlePlaceholder}
            className="text-lg font-semibold"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel>{dict.documents.docType}</FieldLabel>
              <SelectInput
                value={docType}
                onChange={(e) => {
                  setDocType(e.target.value as DocumentType);
                  markDirty();
                }}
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
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  markDirty();
                }}
              >
                <option value="">{dict.documents.standalone}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          <TextArea
            rows={18}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              markDirty();
            }}
            placeholder={dict.documents.contentPlaceholder}
            className="min-h-[420px] font-sans leading-relaxed"
          />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(restoreVersionId)}
        title={dict.documents.restoreVersion}
        message={dict.documents.restoreVersionConfirm}
        confirmLabel={dict.common.restore}
        cancelLabel={dict.common.cancel}
        busy={busy}
        onConfirm={() => void handleConfirmRestoreVersion()}
        onCancel={() => setRestoreVersionId(null)}
      />

      <ConfirmDialog
        open={trashOpen}
        title={dict.documents.confirmTrashTitle}
        message={dict.documents.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={busy}
        onConfirm={() => void handleMoveToTrash()}
        onCancel={() => setTrashOpen(false)}
      />
    </AppShell>
  );
}
