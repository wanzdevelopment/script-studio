import React, { useState } from "react";
import { GitCompare, History, RotateCcw } from "lucide-react";
import {
  REVISION_COLORS,
  SCREENPLAY_VERSION_LABELS,
  type RevisionColor,
} from "@shared/domain/enums";
import {
  REVISION_COLOR_STYLES,
  type ScreenplayVersionSummary,
} from "@shared/domain/screenplay";
import { formatDateTime } from "@shared/utils/format";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { Input, Select, Textarea } from "@renderer/components/ui/FormFields";
import { ConfirmDialog, Modal } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function RevisionsModal({
  open,
  versions,
  activeRevisionColor,
  onClose,
  onCreateVersion,
  onRestoreVersion,
  onCompareVersion,
}: {
  open: boolean;
  versions: ScreenplayVersionSummary[];
  activeRevisionColor: RevisionColor;
  onClose: () => void;
  onCreateVersion: (payload: {
    label: string;
    revisionColor: RevisionColor;
    notes: string;
    markAsCurrent: boolean;
  }) => Promise<void>;
  onRestoreVersion: (versionId: string) => Promise<void>;
  onCompareVersion: (versionId: string) => void;
}) {
  const { dict, locale } = useI18n();
  const [preset, setPreset] = useState<string>("Draft 2");
  const [customLabel, setCustomLabel] = useState("");
  const [revisionColor, setRevisionColor] =
    useState<RevisionColor>(activeRevisionColor);
  const [notes, setNotes] = useState("");
  const [markAsCurrent, setMarkAsCurrent] = useState(true);
  const [creating, setCreating] = useState(false);

  const [restoreTarget, setRestoreTarget] =
    useState<ScreenplayVersionSummary | null>(null);
  const [restoring, setRestoring] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const label = customLabel.trim() || preset;
    if (!label) return;
    setCreating(true);
    try {
      await onCreateVersion({
        label,
        revisionColor,
        notes: notes.trim(),
        markAsCurrent,
      });
      setCustomLabel("");
      setNotes("");
    } finally {
      setCreating(false);
    }
  }

  async function confirmRestore() {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      await onRestoreVersion(restoreTarget.id);
      setRestoreTarget(null);
    } finally {
      setRestoring(false);
    }
  }

  return (
    <>
      <Modal
        open={open}
        title={dict.editor.revisionsModal.title}
        onClose={onClose}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5"
          >
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              {dict.editor.revisionsModal.createSnapshot}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Select
                label={dict.editor.revisionsModal.presetLabel}
                value={preset}
                onChange={(e) => setPreset(e.target.value)}
              >
                {SCREENPLAY_VERSION_LABELS.map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl}
                  </option>
                ))}
              </Select>
              <Input
                label={`${dict.editor.revisionsModal.customLabel} (${dict.common.optional})`}
                value={customLabel}
                placeholder={preset}
                onChange={(e) => setCustomLabel(e.target.value)}
              />
              <Select
                label={dict.editor.revision.revisionColor}
                value={revisionColor}
                onChange={(e) =>
                  setRevisionColor(e.target.value as RevisionColor)
                }
              >
                {REVISION_COLORS.map((col) => (
                  <option key={col} value={col}>
                    {dict.editor.revision.colors[col]}
                  </option>
                ))}
              </Select>
            </div>
            <Textarea
              label={dict.editor.revisionsModal.notesLabel}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={markAsCurrent}
                  onChange={(e) => setMarkAsCurrent(e.target.checked)}
                />
                {dict.editor.revisionsModal.markCurrent}
              </label>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={creating}
              >
                <History className="h-3.5 w-3.5" />
                {creating
                  ? dict.common.saving
                  : dict.editor.revisionsModal.createSnapshot}
              </Button>
            </div>
          </form>

          <div className="max-h-72 space-y-2 overflow-y-auto">
            {versions.length === 0 ? (
              <p className="text-center text-xs text-[var(--text-muted)]">
                {dict.editor.revisionsModal.noVersions}
              </p>
            ) : (
              versions.map((v) => {
                const colStyle =
                  REVISION_COLOR_STYLES[v.revisionColor ?? "white"];
                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          v{v.versionNumber} · {v.label}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: colStyle.badgeBgHex,
                            color: colStyle.badgeTextHex,
                          }}
                        >
                          {dict.editor.revision.colors[v.revisionColor ?? "white"]}
                        </span>
                        {v.isCurrent && (
                          <Badge tone="saved">
                            {dict.editor.revisionsModal.currentBadge}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {formatDateTime(v.createdAt, locale)}
                      </div>
                      {v.notes && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {v.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onCompareVersion(v.id)}
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                        {dict.editor.revisionsModal.compareWith}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setRestoreTarget(v)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {dict.editor.revisionsModal.restoreAction}
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title={dict.editor.revisionsModal.restoreConfirmTitle}
        message={dict.editor.revisionsModal.restoreConfirmMessage}
        confirmLabel={dict.common.restore}
        cancelLabel={dict.common.cancel}
        busy={restoring}
        onConfirm={confirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </>
  );
}
