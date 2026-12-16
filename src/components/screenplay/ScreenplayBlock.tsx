"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/components/providers/I18nProvider";
import type { ScriptElementType } from "@/lib/domain/enums";
import {
  getElementGeometry,
  getLineHeightPx,
  getScreenplayFontStack,
} from "@/lib/screenplay/formatting";
import type {
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "@/lib/screenplay/types";

export function ScreenplayBlock({
  element,
  prevType,
  settings,
  spaceBeforeLines,
  preferVietnameseSafeFont,
  sceneNumberDisplay,
  isFocused,
  isSearchMatch,
  isActiveSearchMatch,
  characterSuggestions,
  registerRef,
  onFocus,
  onChangeText,
  onSplitEnter,
  onCycleTypeTab,
  onChangeType,
  onBackspaceAtStart,
  onArrowNavigate,
  onPasteMultiLine,
}: {
  element: ClientScriptElement;
  prevType?: ScriptElementType;
  settings: ScreenplaySettingsResolved;
  spaceBeforeLines: number;
  preferVietnameseSafeFont?: boolean;
  sceneNumberDisplay?: string;
  isFocused: boolean;
  isSearchMatch: boolean;
  isActiveSearchMatch: boolean;
  characterSuggestions: string[];
  registerRef: (id: string, el: HTMLTextAreaElement | null) => void;
  onFocus: (id: string) => void;
  onChangeText: (id: string, nextText: string) => void;
  onSplitEnter: (id: string, before: string, after: string) => void;
  onCycleTypeTab: (
    id: string,
    shiftKey: boolean,
    prevType?: ScriptElementType
  ) => void;
  onChangeType: (id: string, nextType: ScriptElementType) => void;
  onBackspaceAtStart: (id: string) => void;
  onArrowNavigate: (id: string, dir: "up" | "down") => void;
  onPasteMultiLine: (id: string, pastedText: string) => void;
}) {
  const { dict } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [acIndex, setAcIndex] = useState(0);
  const [acDismissed, setAcDismissed] = useState(false);

  const geo = getElementGeometry(element.type, settings);
  const lineHeightPx = getLineHeightPx(settings);

  // Auto-resize textarea height cleanly to match wrapped lines (also on width changes)
  useLayoutEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const syncHeight = () => {
      ta.style.height = "0px";
      ta.style.height = `${Math.max(lineHeightPx, ta.scrollHeight)}px`;
    };
    syncHeight();

    if (typeof ResizeObserver === "undefined") return;
    let lastWidth = ta.clientWidth;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? ta.clientWidth;
      if (Math.abs(w - lastWidth) > 0.5) {
        lastWidth = w;
        syncHeight();
      }
    });
    observer.observe(ta);
    return () => observer.disconnect();
  }, [element.content, element.type, settings, lineHeightPx]);

  useEffect(() => {
    setAcIndex(0);
    setAcDismissed(false);
  }, [element.content, element.type]);

  const matchingChars = useMemo(() => {
    if (!isFocused || element.type !== "character" || acDismissed) return [];
    const q = element.content.trim().toUpperCase();
    return characterSuggestions
      .filter((name) => {
        const up = name.toUpperCase();
        if (!q) return true;
        return up.startsWith(q) && up !== q;
      })
      .slice(0, 6);
  }, [isFocused, element.type, element.content, characterSuggestions, acDismissed]);

  const fontStack = getScreenplayFontStack(settings.fontFamily, {
    preferVietnameseSafe: preferVietnameseSafeFont,
    text: element.content,
  });

  const marginTopPx = spaceBeforeLines * lineHeightPx;
  const leftMarginPx = settings.margins.leftIn * 96;
  const rightMarginPx = settings.margins.rightIn * 96;
  const leftSceneNumOffset = Math.min(44, Math.max(24, leftMarginPx - 14));
  const rightSceneNumOffset = Math.min(40, Math.max(20, rightMarginPx - 12));

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Character cue autocomplete navigation
    if (matchingChars.length > 0) {
      if (e.key === "Escape") {
        e.preventDefault();
        setAcDismissed(true);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setAcIndex((i) => (i + 1) % matchingChars.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setAcIndex(
          (i) => (i - 1 + matchingChars.length) % matchingChars.length
        );
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        const chosen = matchingChars[acIndex];
        if (chosen && element.content.trim() !== "") {
          e.preventDefault();
          onChangeText(element.id, geo.uppercase ? chosen.toUpperCase() : chosen);
          return;
        }
      }
    }

    // Alt + 1..8 direct element type shortcuts
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const altMap: Record<string, ScriptElementType> = {
        "1": "scene_heading",
        "2": "action",
        "3": "character",
        "4": "dialogue",
        "5": "parenthetical",
        "6": "transition",
        "7": "shot",
        "8": "director_note",
      };
      if (altMap[e.key]) {
        e.preventDefault();
        onChangeType(element.id, altMap[e.key]);
        return;
      }
    }

    if (e.key === "Tab") {
      e.preventDefault();
      onCycleTypeTab(element.id, e.shiftKey, prevType);
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart ?? element.content.length;
      const end = ta.selectionEnd ?? element.content.length;
      const before = element.content.slice(0, start);
      const after = element.content.slice(end);
      onSplitEnter(element.id, before, after);
      return;
    }

    if (e.key === "Backspace") {
      const ta = e.currentTarget;
      if (ta.selectionStart === 0 && ta.selectionEnd === 0) {
        e.preventDefault();
        onBackspaceAtStart(element.id);
        return;
      }
    }

    if (e.key === "ArrowUp") {
      const ta = e.currentTarget;
      if (ta.selectionStart === 0 && ta.selectionEnd === 0) {
        e.preventDefault();
        onArrowNavigate(element.id, "up");
        return;
      }
    }

    if (e.key === "ArrowDown") {
      const ta = e.currentTarget;
      if (
        ta.selectionStart === element.content.length &&
        ta.selectionEnd === element.content.length
      ) {
        e.preventDefault();
        onArrowNavigate(element.id, "down");
        return;
      }
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const text = e.clipboardData.getData("text/plain");
    if (text && text.includes("\n")) {
      e.preventDefault();
      onPasteMultiLine(element.id, text);
    }
  }

  const placeholder =
    dict.editor.placeholders[element.type] ||
    dict.editor.placeholders.general;

  return (
    <div
      className={`relative group ${
        isActiveSearchMatch
          ? "ring-2 ring-[var(--status-warning)] rounded-xs bg-[var(--status-warning-bg)]/45"
          : isSearchMatch
            ? "bg-[var(--status-warning-bg)]/25 rounded-xs"
            : ""
      }`}
      style={{
        marginTop: `${marginTopPx}px`,
        paddingLeft: `${geo.marginLeftIn}in`,
        paddingRight: `${geo.marginRightIn}in`,
      }}
    >
      {/* Left/Right Scene Number Gutters */}
      {element.type === "scene_heading" && sceneNumberDisplay && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 w-7 text-right font-bold select-none text-[var(--text-secondary)]"
            style={{
              left: `-${leftSceneNumOffset}px`,
              fontFamily: fontStack,
              fontSize: `${settings.fontSizePt}pt`,
              lineHeight: `${lineHeightPx}px`,
            }}
          >
            {sceneNumberDisplay}
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 w-7 text-left font-bold select-none text-[var(--text-secondary)]"
            style={{
              right: `-${rightSceneNumOffset}px`,
              fontFamily: fontStack,
              fontSize: `${settings.fontSizePt}pt`,
              lineHeight: `${lineHeightPx}px`,
            }}
          >
            {sceneNumberDisplay}
          </span>
        </>
      )}

      {/* Subtle active indicator on left margin */}
      {isFocused && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-2.5 top-0.5 bottom-0.5 w-0.5 rounded bg-[var(--accent-primary)]/60"
        />
      )}

      <textarea
        ref={(node) => {
          textareaRef.current = node;
          registerRef(element.id, node);
        }}
        rows={1}
        value={element.content}
        placeholder={isFocused || !element.content ? placeholder : ""}
        onFocus={() => onFocus(element.id)}
        onChange={(e) => onChangeText(element.id, e.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        spellCheck
        data-element-id={element.id}
        data-element-type={element.type}
        className={`block w-full resize-none overflow-hidden bg-transparent p-0 text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/45 focus:outline-none ${
          geo.uppercase ? "uppercase" : ""
        } ${geo.bold ? "font-bold" : "font-normal"} ${
          geo.italic ? "italic text-[var(--text-secondary)]" : ""
        }`}
        style={{
          fontFamily: fontStack,
          fontSize: `${settings.fontSizePt}pt`,
          lineHeight: `${lineHeightPx}px`,
          textAlign: geo.textAlign,
        }}
      />

      {/* Character Autocomplete Dropdown */}
      {matchingChars.length > 0 && (
        <div
          className="absolute z-30 mt-0.5 w-56 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 shadow-md"
          style={{ left: `${geo.marginLeftIn}in` }}
        >
          {matchingChars.map((name, idx) => (
            <button
              key={name}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChangeText(
                  element.id,
                  geo.uppercase ? name.toUpperCase() : name
                );
              }}
              style={{ fontFamily: fontStack }}
              className={`block w-full px-2.5 py-1 text-left text-xs cursor-pointer ${
                geo.uppercase ? "uppercase" : ""
              } ${
                idx === acIndex
                  ? "bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold"
                  : "text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
