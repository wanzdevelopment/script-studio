"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";

interface PreviewResponse {
  importJobId: string;
  format: string;
  originalFileName: string;
  elementCount: number;
  sceneCount: number;
  wordCount: number;
  warning: string | null;
  previewElements: Array<{ type: string; content: string }>;
}

export function ImportScreenplayModal({
  open,
  projectId,
  currentScreenplayId,
  onClose,
  onImported,
}: {
  open: boolean;
  projectId: string;
  currentScreenplayId?: string;
  onClose: () => void;
  onImported?: (screenplayId: string) => void;
}) {
  const { dict } = useI18n();
  const router = useRouter();

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mode, setMode] = useState<"new_screenplay" | "replace_screenplay">(
    "new_screenplay"
  );
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handlePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("projectId", projectId);

      const res = await fetch("/api/import/preview", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err?.error || dict.common.saveError);
        return;
      }
      const data: PreviewResponse = await res.json();
      setPreview(data);
      setNewTitle(data.originalFileName.replace(/\.[^.]+$/, ""));
    } catch {
      setError(dict.common.saveError);
    } finally {
      setBusy(false);
    }
  }

  async function handleCommit() {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          importJobId: preview.importJobId,
          projectId,
          mode,
          screenplayTitle: newTitle.trim() || undefined,
          targetScreenplayId:
            mode === "replace_screenplay" ? currentScreenplayId : undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err?.error || dict.common.saveError);
        return;
      }
      const { screenplay } = await res.json();
      setPreview(null);
      setFile(null);
      onClose();
      if (onImported) {
        onImported(screenplay.id);
      } else {
        router.push(`/projects/${projectId}/screenplay/${screenplay.id}`);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      title={dict.exportImport.importTitle}
      onClose={() => {
        setPreview(null);
        setError("");
        onClose();
      }}
      maxWidth="max-w-2xl"
    >
      {!preview ? (
        <form onSubmit={handlePreview} className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">
            {dict.exportImport.uploadPrompt}
          </p>
          <input
            type="file"
            accept=".fountain,.fdx,.docx,.txt,.pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded file:border file:border-[var(--border-subtle)] file:bg-[var(--bg-canvas)] file:px-3 file:py-1.5 file:text-xs file:font-medium"
          />

          {error && (
            <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={!file || busy}>
              <Upload className="h-3.5 w-3.5" />
              {busy ? dict.common.loading : dict.exportImport.previewAction}
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{preview.format.toUpperCase()}</Badge>
            <Badge>
              {preview.sceneCount} {dict.dashboard.scenesCount}
            </Badge>
            <Badge>
              {preview.wordCount} {dict.dashboard.wordsCount}
            </Badge>
            <Badge>{preview.elementCount} blocks</Badge>
          </div>

          {preview.warning === "PDF_PARTIAL_EXTRACTION" && (
            <div className="rounded border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-3 py-2 text-xs">
              {dict.exportImport.pdfDisclaimer}
            </div>
          )}

          <div className="max-h-60 overflow-y-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-screenplay text-xs space-y-1.5">
            {preview.previewElements.map((el, idx) => (
              <div key={idx}>
                <span className="mr-2 text-[10px] uppercase text-[var(--text-muted)]">
                  [{el.type}]
                </span>
                <span>{el.content}</span>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={dict.exportImport.importMode}
              value={mode}
              onChange={(e) =>
                setMode(
                  e.target.value as "new_screenplay" | "replace_screenplay"
                )
              }
            >
              <option value="new_screenplay">
                {dict.exportImport.modeNewScreenplay}
              </option>
              {currentScreenplayId && (
                <option value="replace_screenplay">
                  {dict.exportImport.modeReplaceScreenplay}
                </option>
              )}
            </Select>

            {mode === "new_screenplay" && (
              <Input
                label={dict.exportImport.newScreenplayTitleLabel}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            )}
          </div>

          {error && (
            <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPreview(null)}
            >
              {dict.common.back}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              onClick={handleCommit}
            >
              {busy ? dict.common.saving : dict.exportImport.confirmImport}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
