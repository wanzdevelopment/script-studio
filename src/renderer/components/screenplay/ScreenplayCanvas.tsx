import React from "react";
import type { ScriptElementType } from "@shared/domain/enums";
import {
  getElementGeometry,
  getLineHeightPx,
  getPaperDimensionsIn,
  getScreenplayFontStack,
} from "@shared/domain/screenplay";
import type {
  PaginatedBlock,
  PaginationResult,
  ScreenplaySettingsResolved,
} from "@shared/domain/screenplay";
import { useI18n } from "@renderer/providers/I18nProvider";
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
  const lineHeightPx = getLineHeightPx(settings);

  const flatPrevTypes = new Map<string, ScriptElementType | undefined>();
  const seenPrimaryElementIds = new Set<string>();
  let runningPrev: ScriptElementType | undefined;

  for (const page of pagination.pages) {
    for (const block of page.blocks) {
      if (block.kind === "dual_dialogue") {
        for (const item of [...block.left, ...block.right]) {
          flatPrevTypes.set(item.element.id, runningPrev);
          runningPrev = item.element.type;
        }
      } else {
        if (!flatPrevTypes.has(block.element.id)) {
          flatPrevTypes.set(block.element.id, runningPrev);
          runningPrev = block.element.type;
        }
      }
    }
  }

  function renderBlock(block: PaginatedBlock, blockKey: string) {
    if (block.kind === "dual_dialogue") {
      const marginTopPx = block.spaceBeforeLines * lineHeightPx;
      const anyMarked = [...block.left, ...block.right].some(
        (x) => x.element.revisionMarked
      );
      return (
        <div
          key={blockKey}
          className="relative grid grid-cols-2 gap-4 rounded-xs border border-dashed border-[var(--border-subtle)]/80 px-1 py-0.5"
          style={{ marginTop: `${marginTopPx}px` }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2.5 left-1.5 bg-[var(--bg-surface)] px-1 text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            {dict.editor.dualDialogue.active}
          </span>
          {anyMarked && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-[-26px] w-4 text-center font-bold text-[var(--accent-primary)]"
              style={{
                fontFamily: pageFontStack,
                fontSize: `${settings.fontSizePt}pt`,
                lineHeight: `${lineHeightPx}px`,
              }}
            >
              *
            </span>
          )}
          <div className="min-w-0">
            {block.left.map((item) => (
              <ScreenplayBlock
                key={item.element.id}
                element={item.element}
                prevType={flatPrevTypes.get(item.element.id)}
                settings={settings}
                spaceBeforeLines={item.spaceBeforeLines}
                preferVietnameseSafeFont={preferVietnameseSafe}
                inDualColumn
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
          <div className="min-w-0 border-l border-dotted border-[var(--border-subtle)] pl-3">
            {block.right.map((item) => (
              <ScreenplayBlock
                key={item.element.id}
                element={item.element}
                prevType={flatPrevTypes.get(item.element.id)}
                settings={settings}
                spaceBeforeLines={item.spaceBeforeLines}
                preferVietnameseSafeFont={preferVietnameseSafe}
                inDualColumn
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
        </div>
      );
    }

    const alreadyRendered = seenPrimaryElementIds.has(block.element.id);
    if (!alreadyRendered) {
      seenPrimaryElementIds.add(block.element.id);
    }

    // Continuation slice of a dialogue split across pages: render non-destructive (CONT'D) preview strip
    if (alreadyRendered && block.isSplitContinuation) {
      const geo = getElementGeometry(block.element.type, settings);
      return (
        <div
          key={blockKey}
          onClick={() => onFocus(block.element.id)}
          role="button"
          tabIndex={-1}
          title={block.continuedCharacterCue}
          className="cursor-pointer rounded-xs border-l-2 border-[var(--accent-primary)]/40 bg-[var(--accent-soft)]/20 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--accent-soft)]/35"
          style={{
            marginTop: `${block.spaceBeforeLines * lineHeightPx}px`,
            paddingLeft: `${geo.marginLeftIn}in`,
            paddingRight: `${geo.marginRightIn}in`,
            fontFamily: pageFontStack,
            fontSize: `${settings.fontSizePt}pt`,
            lineHeight: `${lineHeightPx}px`,
          }}
        >
          {block.continuedCharacterCue && (
            <div className="font-semibold uppercase text-[var(--text-primary)]">
              {block.continuedCharacterCue}
            </div>
          )}
          <div className="whitespace-pre-wrap">{block.sliceText}</div>
          {block.moreMarker && (
            <div className="text-center text-[var(--text-secondary)]">
              {block.moreMarker}
            </div>
          )}
        </div>
      );
    }

    return (
      <ScreenplayBlock
        key={blockKey}
        element={block.element}
        prevType={flatPrevTypes.get(block.element.id)}
        settings={settings}
        spaceBeforeLines={block.spaceBeforeLines}
        preferVietnameseSafeFont={preferVietnameseSafe}
        sceneNumberDisplay={block.sceneNumberDisplay}
        moreMarker={block.moreMarker}
        continuedCharacterCue={block.continuedCharacterCue}
        isFocused={focusedElementId === block.element.id}
        isSearchMatch={searchMatchIds.has(block.element.id)}
        isActiveSearchMatch={activeSearchMatchId === block.element.id}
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
    );
  }

  if (viewMode === "continuous") {
    return (
      <div className="flex justify-center overflow-x-auto px-3 py-6 sm:px-6">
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
                <div className="my-6 flex select-none items-center gap-3">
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
              {page.blocks.map((block, bIdx) =>
                renderBlock(block, `cont-p${page.pageNumber}-b${bIdx}`)
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  const pageNumTopIn = Math.max(0.25, settings.margins.topIn * 0.45);
  return (
    <div className="flex flex-col items-center gap-6 overflow-x-auto px-3 py-6 sm:px-6">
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
          {page.pageNumber > 1 && (
            <div
              className="pointer-events-none absolute select-none text-[11pt] text-[var(--text-secondary)]"
              style={{
                top: `${pageNumTopIn}in`,
                right: `${settings.margins.rightIn}in`,
                fontFamily: pageFontStack,
              }}
            >
              {page.pageNumber}.
            </div>
          )}

          {page.blocks.map((block, bIdx) =>
            renderBlock(block, `page-${page.pageNumber}-b${bIdx}`)
          )}
        </div>
      ))}
    </div>
  );
}
