"use client";

import React from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Button } from "@/components/ui/Button";

export function FindReplaceBar({
  open,
  findText,
  replaceText,
  caseSensitive,
  matchCount,
  activeMatchIndex,
  onFindTextChange,
  onReplaceTextChange,
  onToggleCaseSensitive,
  onPrev,
  onNext,
  onReplaceOne,
  onReplaceAll,
  onClose,
}: {
  open: boolean;
  findText: string;
  replaceText: string;
  caseSensitive: boolean;
  matchCount: number;
  activeMatchIndex: number;
  onFindTextChange: (v: string) => void;
  onReplaceTextChange: (v: string) => void;
  onToggleCaseSensitive: () => void;
  onPrev: () => void;
  onNext: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}) {
  const { dict } = useI18n();
  if (!open) return null;

  return (
    <div className="fixed right-4 top-14 z-40 w-80 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {dict.editor.findReplace}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1">
          <input
            type="text"
            autoFocus
            value={findText}
            onChange={(e) => onFindTextChange(e.target.value)}
            placeholder={dict.editor.findBar.findPlaceholder}
            className="h-8 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onToggleCaseSensitive}
            title={dict.editor.findBar.caseSensitive}
            className={`h-8 rounded border px-2 text-xs font-mono cursor-pointer ${
              caseSensitive
                ? "border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] text-[var(--text-muted)]"
            }`}
          >
            Aa
          </button>
          <button
            type="button"
            onClick={onPrev}
            title={dict.editor.findBar.previous}
            className="h-8 rounded border border-[var(--border-subtle)] px-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onNext}
            title={dict.editor.findBar.next}
            className="h-8 rounded border border-[var(--border-subtle)] px-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="text-[11px] text-[var(--text-muted)]">
          {findText
            ? `${matchCount > 0 ? activeMatchIndex + 1 : 0} / ${matchCount} ${dict.editor.findBar.matchCount}`
            : ""}
        </div>

        <input
          type="text"
          value={replaceText}
          onChange={(e) => onReplaceTextChange(e.target.value)}
          placeholder={dict.editor.findBar.replacePlaceholder}
          className="h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
        />

        <div className="flex justify-end gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={matchCount === 0}
            onClick={onReplaceOne}
          >
            {dict.editor.findBar.replace}
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={matchCount === 0}
            onClick={onReplaceAll}
          >
            {dict.editor.findBar.replaceAll}
          </Button>
        </div>
      </div>
    </div>
  );
}
