"use client";

import React from "react";
import { useI18n } from "@/components/providers/I18nProvider";
import type { ScriptElementType } from "@/lib/domain/enums";
import { getScreenplayFontStack } from "@/lib/screenplay/formatting";
import { getPaperDimensionsIn } from "@/lib/screenplay/pagination";
import type {
  PaginationResult,
  ScreenplaySettingsResolved,
} from "@/lib/screenplay/types";
import { ScreenplayBlock } from "./ScreenplayBlock";

export function ScreenplayCanvas({
  pagination,
  settings,
  writingLanguage,
  viewMode,
  focusedElementId,
  searchMatchIds,
  activeSearchMatchId,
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
  pagination: PaginationResult;
  settings: ScreenplaySettingsResolved;
  writingLanguage?: string;
  viewMode: "page" | "continuous";
  focusedElementId: string | null;
  searchMatchIds: Set<string>;
  activeSearchMatchId: string | null;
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
  const paper = getPaperDimensionsIn(settings.paperSize);
  const preferVietnameseSafe =
    settings.formatStandard === "vietnamese_custom" ||
    writingLanguage === "vi" ||
    writingLanguage === "bilingual";
  const pageFontStack = getScreenplayFontStack(settings.fontFamily, {
    preferVietnameseSafe,
  });

  const flatPrevTypes = new Map<string, ScriptElementType | undefined>();
  let runningPrev: ScriptElementType | undefined;
  for (const page of pagination.pages) {
    for (const item of page.elements) {
      flatPrevTypes.set(item.element.id, runningPrev);
      runningPrev = item.element.type;
    }
  }

  if (viewMode === "continuous") {
    return (
      <div className="flex justify-center py-6 px-3 sm:px-6 overflow-x-auto">
        <div
          className="relative rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm"
          style={{
            width: `${paper.widthIn}in`,
            minWidth: `${paper.widthIn}in`,
            minHeight: `${paper.heightIn}in`,
            paddingTop: `${settings.margins.topIn}in`,
            paddingBottom: `${settings.margins.bottomIn}in`,
            paddingLeft: `${settings.margins.leftIn}in`,
            paddingRight: `${settings.margins.rightIn}in`,
          }}
        >
          {pagination.pages.map((page, pIdx) => (
            <React.Fragment key={page.pageNumber}>
              {pIdx > 0 && (
                <div className="my-6 flex items-center gap-3 select-none">
                  <div className="h-px flex-1 border-t border-dashed border-[var(--border-strong)]" />
                  <span
                    className="text-[11px] text-[var(--text-muted)]"
                    style={{ fontFamily: pageFontStack }}
                  >
                    {dict.editor.statusBar.pagePrefix} {page.pageNumber}.
                  </span>
                  <div className="h-px flex-1 border-t border-dashed border-[var(--border-strong)]" />
                </div>
              )}
              {page.elements.map((item) => (
                <ScreenplayBlock
                  key={item.element.id}
                  element={item.element}
                  prevType={flatPrevTypes.get(item.element.id)}
                  settings={settings}
                  spaceBeforeLines={item.spaceBeforeLines}
                  preferVietnameseSafeFont={preferVietnameseSafe}
                  sceneNumberDisplay={item.sceneNumberDisplay}
                  isFocused={focusedElementId === item.element.id}
                  isSearchMatch={searchMatchIds.has(item.element.id)}
                  isActiveSearchMatch={activeSearchMatchId === item.element.id}
                  characterSuggestions={characterSuggestions}
                  registerRef={registerRef}
                  onFocus={onFocus}
                  onChangeText={onChangeText}
                  onSplitEnter={onSplitEnter}
                  onCycleTypeTab={onCycleTypeTab}
                  onChangeType={onChangeType}
                  onBackspaceAtStart={onBackspaceAtStart}
                  onArrowNavigate={onArrowNavigate}
                  onPasteMultiLine={onPasteMultiLine}
                />
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  // Page View: physical pages with authentic page numbers & spacing
  const pageNumTopIn = Math.max(0.25, settings.margins.topIn * 0.45);
  return (
    <div className="flex flex-col items-center gap-6 py-6 px-3 sm:px-6 overflow-x-auto">
      {pagination.pages.map((page) => (
        <div
          key={page.pageNumber}
          className="relative rounded-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm"
          style={{
            width: `${paper.widthIn}in`,
            minWidth: `${paper.widthIn}in`,
            minHeight: `${paper.heightIn}in`,
            paddingTop: `${settings.margins.topIn}in`,
            paddingBottom: `${settings.margins.bottomIn}in`,
            paddingLeft: `${settings.margins.leftIn}in`,
            paddingRight: `${settings.margins.rightIn}in`,
          }}
        >
          {/* Standard screenplay page number starts on page 2 top-right */}
          {page.pageNumber > 1 && (
            <div
              className="pointer-events-none absolute text-[11pt] text-[var(--text-secondary)] select-none"
              style={{
                top: `${pageNumTopIn}in`,
                right: `${settings.margins.rightIn}in`,
                fontFamily: pageFontStack,
              }}
            >
              {page.pageNumber}.
            </div>
          )}

          {page.elements.map((item) => (
            <ScreenplayBlock
              key={item.element.id}
              element={item.element}
              prevType={flatPrevTypes.get(item.element.id)}
              settings={settings}
              spaceBeforeLines={item.spaceBeforeLines}
              preferVietnameseSafeFont={preferVietnameseSafe}
              sceneNumberDisplay={item.sceneNumberDisplay}
              isFocused={focusedElementId === item.element.id}
              isSearchMatch={searchMatchIds.has(item.element.id)}
              isActiveSearchMatch={activeSearchMatchId === item.element.id}
              characterSuggestions={characterSuggestions}
              registerRef={registerRef}
              onFocus={onFocus}
              onChangeText={onChangeText}
              onSplitEnter={onSplitEnter}
              onCycleTypeTab={onCycleTypeTab}
              onChangeType={onChangeType}
              onBackspaceAtStart={onBackspaceAtStart}
              onArrowNavigate={onArrowNavigate}
              onPasteMultiLine={onPasteMultiLine}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
