import React, { useEffect, useState } from "react";
import { DEFAULT_SHORTCUTS, type EditorShortcuts } from "@shared/domain/enums";
import { Button } from "@renderer/components/ui/Button";
import { Input } from "@renderer/components/ui/FormFields";
import { Modal } from "@renderer/components/ui/Modal";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ShortcutsModal({
  open,
  shortcuts,
  onClose,
  onSaveShortcuts,
}: {
  open: boolean;
  shortcuts: EditorShortcuts;
  onClose: () => void;
  onSaveShortcuts: (next: EditorShortcuts) => Promise<void>;
}) {
  const { dict } = useI18n();
  const [draft, setDraft] = useState<EditorShortcuts>(shortcuts);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(shortcuts);
    }
  }, [open, shortcuts]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveShortcuts(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={dict.editor.shortcutsModal.title}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {dict.editor.shortcutsModal.subtitle}
        </p>

        <div className="space-y-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
          <div>{dict.editor.shortcutsModal.tabHint}</div>
          <div>{dict.editor.shortcutsModal.enterHint}</div>
          <div>
            Alt + 1..8: Scene / Action / Character / Dialogue / Parenthetical /
            Transition / Shot / Director Note
          </div>
          <div>{dict.editor.dualDialogue.hint}</div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={dict.editor.shortcutsModal.saveAction}
            value={draft.save}
            onChange={(e) => setDraft({ ...draft, save: e.target.value })}
          />
          <Input
            label={dict.editor.shortcutsModal.findAction}
            value={draft.find}
            onChange={(e) => setDraft({ ...draft, find: e.target.value })}
          />
          <Input
            label={dict.editor.shortcutsModal.replaceAction}
            value={draft.replace}
            onChange={(e) => setDraft({ ...draft, replace: e.target.value })}
          />
          <Input
            label={dict.editor.shortcutsModal.focusAction}
            value={draft.focusMode}
            onChange={(e) => setDraft({ ...draft, focusMode: e.target.value })}
          />
          <Input
            label={dict.editor.shortcutsModal.undoAction}
            value={draft.undo}
            onChange={(e) => setDraft({ ...draft, undo: e.target.value })}
          />
          <Input
            label={dict.editor.shortcutsModal.redoAction}
            value={draft.redo}
            onChange={(e) => setDraft({ ...draft, redo: e.target.value })}
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setDraft(DEFAULT_SHORTCUTS)}
          >
            {dict.editor.shortcutsModal.resetDefaults}
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? dict.common.saving : dict.common.save}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
