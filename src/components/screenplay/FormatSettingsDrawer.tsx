"use client";

import React, { useEffect, useState } from "react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import {
  FONT_FAMILIES,
  HEADING_STYLE_RULES,
  PAPER_SIZES,
  SCENE_NUMBERING_RULES,
  SCRIPT_FORMATS,
  type FontFamily,
  type HeadingStyleRule,
  type PaperSize,
  type SceneNumberingRule,
  type ScriptFormat,
} from "@/lib/domain/enums";
import { FONT_FAMILY_LABELS } from "@/lib/screenplay/formatting";
import type { ScreenplaySettingsResolved } from "@/lib/screenplay/types";

export function FormatSettingsDrawer({
  open,
  initialSettings,
  onClose,
  onSaveSettings,
}: {
  open: boolean;
  initialSettings: ScreenplaySettingsResolved;
  onClose: () => void;
  onSaveSettings: (next: ScreenplaySettingsResolved) => Promise<void>;
}) {
  const { dict } = useI18n();
  const [draft, setDraft] = useState<ScreenplaySettingsResolved>(initialSettings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(initialSettings);
    }
  }, [open, initialSettings]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={dict.editor.formatSettings}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label={dict.projects.fields.scriptFormat}
          value={draft.formatStandard}
          onChange={(e) =>
            setDraft({ ...draft, formatStandard: e.target.value as ScriptFormat })
          }
        >
          {SCRIPT_FORMATS.map((sf) => (
            <option key={sf} value={sf}>
              {dict.projects.formats[sf]}
            </option>
          ))}
        </Select>

        {draft.formatStandard === "vietnamese_custom" && (
          <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {dict.projects.formats.vietnameseDisclaimer}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label={dict.projects.detail.paperSize}
            value={draft.paperSize}
            onChange={(e) =>
              setDraft({ ...draft, paperSize: e.target.value as PaperSize })
            }
          >
            {PAPER_SIZES.map((ps) => (
              <option key={ps} value={ps}>
                {ps === "us_letter" ? "US Letter" : "A4"}
              </option>
            ))}
          </Select>

          <Select
            label={dict.projects.detail.fontFamily}
            value={draft.fontFamily}
            onChange={(e) =>
              setDraft({ ...draft, fontFamily: e.target.value as FontFamily })
            }
          >
            {FONT_FAMILIES.map((ff) => (
              <option key={ff} value={ff}>
                {FONT_FAMILY_LABELS[ff]}
              </option>
            ))}
          </Select>

          <Input
            label={dict.projects.detail.fontSizePt}
            type="number"
            min={8}
            max={20}
            value={draft.fontSizePt}
            onChange={(e) =>
              setDraft({ ...draft, fontSizePt: Number(e.target.value) })
            }
          />

          <Input
            label={dict.projects.detail.lineHeight}
            type="number"
            step={0.05}
            min={0.85}
            max={2.0}
            value={draft.lineHeight}
            onChange={(e) =>
              setDraft({ ...draft, lineHeight: Number(e.target.value) })
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Input
            label={dict.projects.detail.marginTop}
            type="number"
            step={0.1}
            min={0.25}
            max={3}
            value={draft.margins.topIn}
            onChange={(e) =>
              setDraft({
                ...draft,
                margins: { ...draft.margins, topIn: Number(e.target.value) },
              })
            }
          />
          <Input
            label={dict.projects.detail.marginBottom}
            type="number"
            step={0.1}
            min={0.25}
            max={3}
            value={draft.margins.bottomIn}
            onChange={(e) =>
              setDraft({
                ...draft,
                margins: { ...draft.margins, bottomIn: Number(e.target.value) },
              })
            }
          />
          <Input
            label={dict.projects.detail.marginLeft}
            type="number"
            step={0.1}
            min={0.5}
            max={3}
            value={draft.margins.leftIn}
            onChange={(e) =>
              setDraft({
                ...draft,
                margins: { ...draft.margins, leftIn: Number(e.target.value) },
              })
            }
          />
          <Input
            label={dict.projects.detail.marginRight}
            type="number"
            step={0.1}
            min={0.25}
            max={3}
            value={draft.margins.rightIn}
            onChange={(e) =>
              setDraft({
                ...draft,
                margins: { ...draft.margins, rightIn: Number(e.target.value) },
              })
            }
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label={dict.projects.detail.sceneNumberingRule}
            value={draft.sceneNumberingRule}
            onChange={(e) =>
              setDraft({
                ...draft,
                sceneNumberingRule: e.target.value as SceneNumberingRule,
              })
            }
          >
            {SCENE_NUMBERING_RULES.map((r) => (
              <option key={r} value={r}>
                {dict.projects.detail.sceneNumberingRules[r]}
              </option>
            ))}
          </Select>

          <Select
            label={dict.projects.detail.headingStyleRule}
            value={draft.headingStyleRule}
            onChange={(e) =>
              setDraft({
                ...draft,
                headingStyleRule: e.target.value as HeadingStyleRule,
              })
            }
          >
            {HEADING_STYLE_RULES.map((r) => (
              <option key={r} value={r}>
                {dict.projects.detail.headingStyleRules[r]}
              </option>
            ))}
          </Select>

          <Input
            label={dict.projects.detail.minutesPerPage}
            type="number"
            step={0.1}
            min={0.2}
            max={5}
            value={draft.minutesPerPageEstimate}
            onChange={(e) =>
              setDraft({
                ...draft,
                minutesPerPageEstimate: Number(e.target.value),
              })
            }
          />
        </div>

        {draft.formatStandard === "vietnamese_custom" && (
          <div className="space-y-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label={dict.projects.detail.viHeadingPrefix}
                value={draft.vietnameseConfig.sceneHeadingPrefixStyle}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    vietnameseConfig: {
                      ...draft.vietnameseConfig,
                      sceneHeadingPrefixStyle: e.target.value as
                        | "noi_ngoai_vi"
                        | "int_ext"
                        | "custom",
                    },
                  })
                }
              >
                <option value="noi_ngoai_vi">
                  {dict.projects.detail.viPrefixStyles.noi_ngoai_vi}
                </option>
                <option value="int_ext">
                  {dict.projects.detail.viPrefixStyles.int_ext}
                </option>
                <option value="custom">
                  {dict.projects.detail.viPrefixStyles.custom}
                </option>
              </Select>
              <Select
                label={dict.projects.detail.viDialogueAlign}
                value={draft.vietnameseConfig.dialogueAlignment}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    vietnameseConfig: {
                      ...draft.vietnameseConfig,
                      dialogueAlignment: e.target.value as
                        | "indented"
                        | "left"
                        | "tabular",
                    },
                  })
                }
              >
                <option value="indented">
                  {dict.projects.detail.viDialogueAlignments.indented}
                </option>
                <option value="left">
                  {dict.projects.detail.viDialogueAlignments.left}
                </option>
                <option value="tabular">
                  {dict.projects.detail.viDialogueAlignments.tabular}
                </option>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={draft.vietnameseConfig.showDirectorNotesElement}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    vietnameseConfig: {
                      ...draft.vietnameseConfig,
                      showDirectorNotesElement: e.target.checked,
                    },
                  })
                }
              />
              {dict.projects.detail.viDirectorNotes}
            </label>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {dict.common.cancel}
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? dict.common.saving : dict.projects.detail.saveFormatSettings}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
