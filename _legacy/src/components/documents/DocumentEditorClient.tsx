"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  History,
  Paperclip,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import {
  AppShell,
  type AppShellUser,
  type AppShellWorkspace,
} from "@/components/layout/AppShell";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/FormFields";
import { ConfirmDialog } from "@/components/ui/Modal";
import { SaveStatusBadge, type SaveState } from "@/components/ui/SaveStatusBadge";
import { DOCUMENT_TYPES } from "@/lib/domain/enums";
import { countWords, formatDateTime } from "@/lib/format";

interface DocVersion {
  id: string;
  versionNumber: number;
  label: string;
  content: string;
  createdAt: string;
}

interface DocAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

interface DocumentDetail {
  id: string;
  title: string;
  docType: string;
  projectId: string | null;
  content: string;
  currentRevision: number;
  updatedAt: string;
  versions: DocVersion[];
  attachments: DocAttachment[];
}

interface LocalDraftPayload {
  title: string;
  content: string;
  savedAt: number;
}

export function DocumentEditorClient({
  documentId,
  user,
  workspace,
  autosaveIntervalSec,
  projects,
}: {
  documentId: string;
  user: AppShellUser;
  workspace: AppShellWorkspace;
  autosaveIntervalSec: number;
  projects: Array<{ id: string; title: string }>;
}) {
  const { dict, locale } = useI18n();
  const router = useRouter();

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState("custom");
  const [projectId, setProjectId] = useState("");
  const [content, setContent] = useState("");

  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [localDraftRecovery, setLocalDraftRecovery] =
    useState<LocalDraftPayload | null>(null);

  const [versionLabel, setVersionLabel] = useState("");
  const [uploading, setUploading] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<DocVersion | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const dirtyRef = useRef(false);
  const storageKey = `script_studio_doc_draft_${documentId}`;

  const loadDocument = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/documents/${documentId}`);
      if (res.ok) {
        const data = await res.json();
        const loaded: DocumentDetail = data.document;
        setDoc(loaded);
        setTitle(loaded.title);
        setDocType(loaded.docType);
        setProjectId(loaded.projectId || "");
        setContent(loaded.content);
        setLastSavedAt(new Date(loaded.updatedAt));
        setSaveState("saved");
        dirtyRef.current = false;

        try {
          const cachedRaw = localStorage.getItem(storageKey);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as LocalDraftPayload;
            const serverTime = new Date(loaded.updatedAt).getTime();
            if (
              cached.savedAt > serverTime &&
              (cached.content !== loaded.content || cached.title !== loaded.title)
            ) {
              setLocalDraftRecovery(cached);
            } else {
              localStorage.removeItem(storageKey);
            }
          }
        } catch {
          // ignore localStorage read issues
        }
      }
    } finally {
      setLoading(false);
    }
  }, [documentId, storageKey]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  const persistDocument = useCallback(
    async (opts?: { createVersion?: boolean; customLabel?: string }) => {
      if (!title.trim()) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSaveState("offline");
        return;
      }

      setSaveState("saving");
      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            docType,
            projectId: projectId || null,
            content,
            ...(opts?.createVersion
              ? {
                  createVersion: true,
                  versionLabel: opts.customLabel || undefined,
                }
              : {}),
          }),
        });

        if (!res.ok) {
          setSaveState("error");
          return;
        }

        const data = await res.json();
        setDoc(data.document);
        setLastSavedAt(new Date(data.document.updatedAt));
        setSaveState("saved");
        dirtyRef.current = false;
        if (opts?.createVersion) {
          setVersionLabel("");
        }
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
      } catch {
        setSaveState(
          typeof navigator !== "undefined" && !navigator.onLine
            ? "offline"
            : "error"
        );
      }
    },
    [documentId, title, docType, projectId, content, storageKey]
  );

  // Cache local draft immediately and schedule debounced autosave
  useEffect(() => {
    if (!dirtyRef.current || loading) return;

    try {
      const payload: LocalDraftPayload = {
        title,
        content,
        savedAt: Date.now(),
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }

    const intervalMs = Math.max(2, autosaveIntervalSec || 5) * 1000;
    const timer = setTimeout(() => {
      persistDocument();
    }, intervalMs);

    return () => clearTimeout(timer);
  }, [
    title,
    docType,
    projectId,
    content,
    autosaveIntervalSec,
    loading,
    persistDocument,
    storageKey,
  ]);

  // Retry sync when connection comes back online
  useEffect(() => {
    const onOnline = () => {
      if (dirtyRef.current) {
        persistDocument();
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [persistDocument]);

  function markDirty() {
    dirtyRef.current = true;
    setSaveState("unsaved");
  }

  async function handleRestoreVersion() {
    if (!restoreTarget) return;
    setActionBusy(true);
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restoreVersionId: restoreTarget.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setDoc(data.document);
        setContent(data.document.content);
        setLastSavedAt(new Date(data.document.updatedAt));
        setSaveState("saved");
        dirtyRef.current = false;
        setRestoreTarget(null);
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAttachmentUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("documentId", documentId);
      if (projectId) formData.append("projectId", projectId);

      const res = await fetch("/api/attachments", {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        await loadDocument();
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAttachment(attId: string) {
    const res = await fetch(`/api/attachments/${attId}`, { method: "DELETE" });
    if (res.ok) {
      await loadDocument();
    }
  }

  async function handleTrashDocument() {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
        router.push("/documents");
      }
    } finally {
      setActionBusy(false);
    }
  }

  if (loading || !doc) {
    return (
      <AppShell user={user} workspace={workspace} pageTitle={dict.common.loading}>
        <div className="text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      </AppShell>
    );
  }

  const words = countWords(content);

  const contextPanel = (
    <div className="space-y-6">
      {/* Version History */}
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <History className="h-3.5 w-3.5" />
          <span>{dict.documents.versionHistory}</span>
        </div>

        <div className="mb-3 flex gap-1.5">
          <input
            type="text"
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            placeholder={dict.documents.versionNotePlaceholder}
            className="h-8 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              persistDocument({
                createVersion: true,
                customLabel: versionLabel.trim(),
              })
            }
          >
            {dict.common.save}
          </Button>
        </div>

        <div className="space-y-2">
          {doc.versions.map((v) => (
            <div
              key={v.id}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  v{v.versionNumber} · {v.label || `v${v.versionNumber}`}
                </span>
                {v.versionNumber !== doc.currentRevision && (
                  <button
                    type="button"
                    onClick={() => setRestoreTarget(v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {dict.documents.restoreVersion}
                  </button>
                )}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                {formatDateTime(v.createdAt, locale)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Attachments */}
      <div className="border-t border-[var(--border-subtle)] pt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Paperclip className="h-3.5 w-3.5" />
            {dict.documents.attachments}
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]">
            <Upload className="h-3 w-3" />
            {uploading ? dict.common.loading : dict.common.upload}
            <input
              type="file"
              className="hidden"
              onChange={handleAttachmentUpload}
              disabled={uploading}
            />
          </label>
        </div>

        {doc.attachments.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            {dict.documents.noAttachments}
          </p>
        ) : (
          <div className="space-y-2">
            {doc.attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs"
              >
                <a
                  href={`/api/attachments/${att.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 flex-1 truncate font-medium text-[var(--accent-primary)] hover:underline"
                >
                  {att.fileName}
                </a>
                <div className="flex shrink-0 items-center gap-1">
                  <a
                    href={`/api/attachments/${att.id}`}
                    download={att.fileName}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    title={dict.common.download}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteAttachment(att.id)}
                    className="rounded p-1 text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] cursor-pointer"
                    title={dict.common.delete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Delete Document */}
      <div className="border-t border-[var(--border-subtle)] pt-4">
        <Button
          variant="danger"
          size="sm"
          className="w-full"
          onClick={() => setConfirmTrash(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {dict.common.delete}
        </Button>
      </div>
    </div>
  );

  return (
    <AppShell
      user={user}
      workspace={workspace}
      pageTitle={title || dict.documents.title}
      pageSubtitle={`${dict.documents.revisionLabel} v${doc.currentRevision}`}
      contextPanelTitle={dict.documents.versionHistory}
      contextPanel={contextPanel}
      headerActions={
        <div className="flex items-center gap-2">
          <SaveStatusBadge state={saveState} lastSavedAt={lastSavedAt} />
          <Button
            variant="primary"
            size="sm"
            onClick={() => persistDocument()}
            disabled={saveState === "saving"}
          >
            <Save className="h-3.5 w-3.5" />
            {dict.common.save}
          </Button>
          <Link href="/documents">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              {dict.common.back}
            </Button>
          </Link>
        </div>
      }
    >
      {/* Local Draft Recovery Banner */}
      {localDraftRecovery && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-4 py-3 text-xs text-[var(--text-primary)]">
          <span>{dict.documents.localDraftBanner}</span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                localStorage.removeItem(storageKey);
                setLocalDraftRecovery(null);
              }}
            >
              {dict.documents.discardLocalDraft}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setTitle(localDraftRecovery.title);
                setContent(localDraftRecovery.content);
                setLocalDraftRecovery(null);
                markDirty();
              }}
            >
              {dict.documents.restoreLocalDraft}
            </Button>
          </div>
        </div>
      )}

      {/* Document Metadata Bar */}
      <div className="mb-4 grid gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <Input
            label={dict.documents.docTitle}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              markDirty();
            }}
          />
        </div>
        <div className="sm:col-span-3">
          <Select
            label={dict.documents.docType}
            value={docType}
            onChange={(e) => {
              setDocType(e.target.value);
              markDirty();
            }}
          >
            {DOCUMENT_TYPES.map((dt) => (
              <option key={dt} value={dt}>
                {dict.documents.types[dt]}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select
            label={dict.documents.linkedProject}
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
          </Select>
        </div>
      </div>

      {/* Writing Surface */}
      <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            markDirty();
          }}
          placeholder={dict.documents.contentPlaceholder}
          rows={22}
          className="w-full resize-y bg-transparent p-6 text-sm leading-7 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-4 py-2 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span>
              {words} {dict.documents.wordCount}
            </span>
            <span>
              {content.length} {dict.documents.charCount}
            </span>
            <Badge>v{doc.currentRevision}</Badge>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => persistDocument({ createVersion: true })}
          >
            <History className="h-3.5 w-3.5" />
            {dict.documents.saveNewVersion}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title={dict.documents.restoreVersion}
        message={dict.documents.restoreVersionConfirm}
        confirmLabel={dict.common.restore}
        cancelLabel={dict.common.cancel}
        busy={actionBusy}
        onConfirm={handleRestoreVersion}
        onCancel={() => setRestoreTarget(null)}
      />

      <ConfirmDialog
        open={confirmTrash}
        title={dict.documents.confirmTrashTitle}
        message={dict.documents.confirmTrashMessage}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        busy={actionBusy}
        onConfirm={handleTrashDocument}
        onCancel={() => setConfirmTrash(false)}
      />
    </AppShell>
  );
}
