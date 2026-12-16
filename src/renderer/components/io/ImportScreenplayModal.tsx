import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderOpen, Upload } from "lucide-react";
import type { ImportPreviewDto } from "@shared/contracts/io.contract";
import { desktopApi } from "@renderer/api/client";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { Input, Select } from "@renderer/components/ui/FormFields";
import { Modal } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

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
  const navigate = useNavigate();

  const [preview, setPreview] = useState<ImportPreviewDto | null>(null);
  const [mode, setMode] = useState<"new_screenplay" | "replace_screenplay">(
    "new_screenplay"
  );
  const [newTitle, setNewTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSelectFile() {
    setBusy(true);
    setError("");
    try {
      const pick = await desktopApi.io.selectImportFile();
      if (pick.canceled || !pick.filePath) {
        return;
      }
      const nextPreview = await desktopApi.io.previewImportFile(pick.filePath);
      setPreview(nextPreview);
      setNewTitle(nextPreview.fileName.replace(/\.[^.]+$/, ""));
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.common.saveError);
    } finally {
      setBusy(false);
    }
  }

  async function handleCommit() {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const committed = await desktopApi.io.commitImportFile({
        projectId,
        filePath: preview.filePath,
        mode,
        newScreenplayTitle: newTitle.trim() || undefined,
        targetScreenplayId:
          mode === "replace_screenplay" ? currentScreenplayId : undefined,
      });
      setPreview(null);
      onClose();
      if (onImported) {
        onImported(committed.screenplayId);
      } else {
        navigate(`/projects/${projectId}/screenplay/${committed.screenplayId}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.common.saveError);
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
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {dict.exportImport.uploadPrompt}
          </p>

          {error && (
            <div className="rounded border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger)]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {dict.common.cancel}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={busy}
              onClick={() => void handleSelectFile()}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {busy ? dict.common.loading : dict.exportImport.previewAction}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {preview.fileName}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{preview.detectedFormat.toUpperCase()}</Badge>
            <Badge>
              {preview.sceneCount} {dict.dashboard.scenesCount}
            </Badge>
            <Badge>
              {preview.wordCount} {dict.dashboard.wordsCount}
            </Badge>
            <Badge>{preview.elementCount} blocks</Badge>
            {preview.dualDialogueGroupCount > 0 && (
              <Badge tone="accent">
                {preview.dualDialogueGroupCount} {dict.editor.dualDialogue.toggle}
              </Badge>
            )}
          </div>

          {preview.warning === "PDF_PARTIAL_EXTRACTION" && (
            <div className="rounded border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-3 py-2 text-xs">
              {dict.exportImport.pdfDisclaimer}
            </div>
          )}

          <div className="font-screenplay max-h-60 space-y-1.5 overflow-y-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs">
            {preview.sampleElements.map((el, idx) => (
              <div key={idx}>
                <span className="mr-2 text-[10px] uppercase text-[var(--text-muted)]">
                  [{el.type}
                  {el.dualDialogueSide ? `·${el.dualDialogueSide}` : ""}]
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
              onClick={() => void handleCommit()}
            >
              <Upload className="h-3.5 w-3.5" />
              {busy ? dict.common.saving : dict.exportImport.confirmImport}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
