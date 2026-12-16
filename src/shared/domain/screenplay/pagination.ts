import {
  getDualDialogueColumnGeometry,
  getElementGeometry,
  getLineHeightPt,
  normalizeCharacterCueName,
} from "./formatting";
import type {
  ClientScriptElement,
  PaginatedBlock,
  PaginatedDualColumnItem,
  PaginatedDualDialogueBlock,
  PaginatedSingleBlock,
  PaginationResult,
  ScreenplayPage,
  ScreenplaySettingsResolved,
} from "./types";

const PAPER_DIMENSIONS_IN = {
  us_letter: { widthIn: 8.5, heightIn: 11.0 },
  a4: { widthIn: 8.27, heightIn: 11.69 },
} as const;

export function getPaperDimensionsIn(paperSize: string) {
  return paperSize === "a4"
    ? PAPER_DIMENSIONS_IN.a4
    : PAPER_DIMENSIONS_IN.us_letter;
}

function getBaseCharsPerInchAt12Pt(fontFamily: string): number {
  if (fontFamily === "inter") return 12.5;
  if (fontFamily === "times_new_roman") return 13.0;
  return 10.0;
}

export function computeMaxCharsPerLine(
  blockWidthIn: number,
  settings: ScreenplaySettingsResolved
): number {
  const safeWidth = Math.max(1.5, blockWidthIn);
  const charsPerInch =
    (12 / Math.max(8, settings.fontSizePt)) *
    getBaseCharsPerInchAt12Pt(settings.fontFamily);
  return Math.max(12, Math.floor(safeWidth * charsPerInch));
}

export function wrapTextToLines(text: string, maxCharsPerLine: number): string[] {
  const limit = Math.max(8, maxCharsPerLine);
  const paragraphs = (text || "").split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      result.push("");
      continue;
    }

    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push("");
      continue;
    }

    let currentLine = "";
    for (const word of words) {
      if (word.length > limit) {
        if (currentLine) {
          result.push(currentLine);
          currentLine = "";
        }
        for (let idx = 0; idx < word.length; idx += limit) {
          const chunk = word.slice(idx, idx + limit);
          if (chunk.length === limit && idx + limit < word.length) {
            result.push(chunk);
          } else {
            currentLine = chunk;
          }
        }
        continue;
      }

      if (!currentLine) {
        currentLine = word;
      } else if (currentLine.length + 1 + word.length <= limit) {
        currentLine = `${currentLine} ${word}`;
      } else {
        result.push(currentLine);
        currentLine = word;
      }
    }

    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result.length > 0 ? result : [""];
}

function measureSingleElementLines(
  el: ClientScriptElement,
  blockWidthIn: number,
  settings: ScreenplaySettingsResolved
): string[] {
  const maxChars = computeMaxCharsPerLine(blockWidthIn, settings);
  return wrapTextToLines(el.content, maxChars);
}

interface InternalMeasuredBlock {
  block: PaginatedBlock;
  wrappedLines?: string[];
  characterCueForDialogue?: string;
}

function buildMeasuredBlocks(
  elements: ClientScriptElement[],
  printableWidthIn: number,
  settings: ScreenplaySettingsResolved,
  sceneNumberBySceneId?: Record<string, string>
): {
  blocks: InternalMeasuredBlock[];
  wordCount: number;
  sceneCount: number;
} {
  let wordCount = 0;
  let sceneCount = 0;

  for (const el of elements) {
    const trimmed = el.content.trim();
    if (trimmed) {
      wordCount += trimmed.split(/\s+/).length;
    }
  }

  const blocks: InternalMeasuredBlock[] = [];
  let lastCharacterCue = "";
  const columnWidthIn = Math.max(2.2, (printableWidthIn - 0.35) / 2);

  let i = 0;
  while (i < elements.length) {
    const el = elements[i];
    const groupId = el.dualDialogueGroupId?.trim() || null;

    if (groupId) {
      let j = i;
      const groupElements: ClientScriptElement[] = [];
      while (
        j < elements.length &&
        (elements[j].dualDialogueGroupId?.trim() || null) === groupId
      ) {
        groupElements.push(elements[j]);
        j += 1;
      }

      const leftRaw = groupElements.filter((g) => g.dualDialogueSide !== "right");
      const rightRaw = groupElements.filter(
        (g) => g.dualDialogueSide === "right"
      );

      if (leftRaw.length > 0 && rightRaw.length > 0) {
        const measureSide = (items: ClientScriptElement[]) => {
          const sideItems: PaginatedDualColumnItem[] = [];
          let totalLines = 0;
          items.forEach((item, idx) => {
            const colGeo = getDualDialogueColumnGeometry(item.type, settings);
            const colAvailWidth = Math.max(
              1.6,
              columnWidthIn - colGeo.marginLeftIn - colGeo.marginRightIn
            );
            const lines = measureSingleElementLines(
              item,
              colAvailWidth,
              settings
            );
            const space = idx === 0 ? 0 : colGeo.spaceBeforeLines;
            sideItems.push({
              element: item,
              linesCount: lines.length,
              spaceBeforeLines: space,
            });
            totalLines += space + lines.length;
          });
          return { sideItems, totalLines };
        };

        const leftMeasured = measureSide(leftRaw);
        const rightMeasured = measureSide(rightRaw);

        const dualBlock: PaginatedDualDialogueBlock = {
          kind: "dual_dialogue",
          groupId,
          spaceBeforeLines: 1,
          linesCount: Math.max(
            leftMeasured.totalLines,
            rightMeasured.totalLines,
            2
          ),
          left: leftMeasured.sideItems,
          right: rightMeasured.sideItems,
        };
        blocks.push({ block: dualBlock });
        i = j;
        continue;
      }
    }

    let sceneNumberDisplay: string | undefined;
    if (el.type === "scene_heading") {
      sceneCount += 1;
      if (settings.sceneNumberingRule === "manual") {
        sceneNumberDisplay =
          (el.sceneId && sceneNumberBySceneId?.[el.sceneId]?.trim()) ||
          String(sceneCount);
      } else if (settings.sceneNumberingRule === "auto_numeric") {
        sceneNumberDisplay = String(sceneCount);
      }
      lastCharacterCue = "";
    } else if (el.type === "character") {
      lastCharacterCue = normalizeCharacterCueName(el.content);
    } else if (el.type !== "dialogue" && el.type !== "parenthetical") {
      lastCharacterCue = "";
    }

    const geo = getElementGeometry(el.type, settings);
    const blockWidthIn = Math.max(
      1.5,
      printableWidthIn - geo.marginLeftIn - geo.marginRightIn
    );
    const wrappedLines = measureSingleElementLines(el, blockWidthIn, settings);

    const singleBlock: PaginatedSingleBlock = {
      kind: "single",
      element: el,
      linesCount: wrappedLines.length,
      spaceBeforeLines: geo.spaceBeforeLines,
      sceneNumberDisplay,
    };

    blocks.push({
      block: singleBlock,
      wrappedLines,
      characterCueForDialogue:
        el.type === "dialogue" ? lastCharacterCue : undefined,
    });
    i += 1;
  }

  return { blocks, wordCount, sceneCount };
}

export function paginateScreenplay(
  elements: ClientScriptElement[],
  settings: ScreenplaySettingsResolved,
  sceneNumberBySceneId?: Record<string, string>
): PaginationResult {
  const paper = getPaperDimensionsIn(settings.paperSize);
  const printableWidthIn = Math.max(
    3.5,
    paper.widthIn - settings.margins.leftIn - settings.margins.rightIn
  );
  const printableHeightIn = Math.max(
    5.0,
    paper.heightIn - settings.margins.topIn - settings.margins.bottomIn
  );

  const singleLineHeightIn = getLineHeightPt(settings) / 72;
  const linesPerPage = Math.max(
    24,
    Math.floor(printableHeightIn / singleLineHeightIn)
  );

  const { blocks, wordCount, sceneCount } = buildMeasuredBlocks(
    elements,
    printableWidthIn,
    settings,
    sceneNumberBySceneId
  );

  const pages: ScreenplayPage[] = [];
  let currentPageBlocks: PaginatedBlock[] = [];
  let usedLines = 0;

  const pushPage = () => {
    pages.push({
      pageNumber: pages.length + 1,
      blocks: currentPageBlocks,
    });
    currentPageBlocks = [];
    usedLines = 0;
  };

  for (let i = 0; i < blocks.length; i += 1) {
    const item = blocks[i];
    const spaceBefore =
      currentPageBlocks.length === 0 ? 0 : item.block.spaceBeforeLines;

    if (item.block.kind === "dual_dialogue") {
      const needed = spaceBefore + item.block.linesCount;
      if (currentPageBlocks.length > 0 && usedLines + needed > linesPerPage) {
        pushPage();
      }
      const actualSpace =
        currentPageBlocks.length === 0 ? 0 : item.block.spaceBeforeLines;
      currentPageBlocks.push({
        ...item.block,
        spaceBeforeLines: actualSpace,
      });
      usedLines += actualSpace + item.block.linesCount;
      continue;
    }

    const single = item.block;
    const neededLines = spaceBefore + single.linesCount;

    // Lookahead protection against orphaned scene_heading, character, or parenthetical
    let extraRequiredLines = 0;
    if (single.element.type === "scene_heading" && i + 1 < blocks.length) {
      const next = blocks[i + 1].block;
      extraRequiredLines =
        next.spaceBeforeLines + Math.min(2, next.linesCount);
    } else if (single.element.type === "character" && i + 1 < blocks.length) {
      const next = blocks[i + 1].block;
      if (
        next.kind === "single" &&
        next.element.type === "parenthetical" &&
        i + 2 < blocks.length
      ) {
        const afterParen = blocks[i + 2].block;
        extraRequiredLines =
          next.spaceBeforeLines +
          next.linesCount +
          afterParen.spaceBeforeLines +
          Math.min(2, afterParen.linesCount);
      } else {
        extraRequiredLines =
          next.spaceBeforeLines + Math.min(2, next.linesCount);
      }
    } else if (
      single.element.type === "parenthetical" &&
      i + 1 < blocks.length
    ) {
      const next = blocks[i + 1].block;
      extraRequiredLines =
        next.spaceBeforeLines + Math.min(2, next.linesCount);
    }

    // Long dialogue splitting with (MORE) / CHARACTER (CONT'D)
    const wrapped = item.wrappedLines ?? [single.element.content];
    if (
      single.element.type === "dialogue" &&
      currentPageBlocks.length > 0 &&
      usedLines + neededLines > linesPerPage
    ) {
      const availableLines = linesPerPage - usedLines - spaceBefore;
      // Reserve 1 line for (MORE) and require >= 2 dialogue lines on each side of the break
      const maxContentFirstSlice = availableLines - 1;
      if (
        maxContentFirstSlice >= 2 &&
        wrapped.length - maxContentFirstSlice >= 2
      ) {
        let offset = 0;
        let partIndex = 0;
        const cueName = item.characterCueForDialogue
          ? `${item.characterCueForDialogue} (${settings.formatStandard === "vietnamese_custom" ? "TIẾP THEO" : "CONT'D"})`
          : undefined;
        const moreLabel =
          settings.formatStandard === "vietnamese_custom" ? "(TIẾP)" : "(MORE)";

        while (offset < wrapped.length) {
          const isFirst = partIndex === 0;
          const partSpace =
            currentPageBlocks.length === 0
              ? 0
              : isFirst
                ? single.spaceBeforeLines
                : 0;
          const cueHeaderLines = !isFirst && cueName ? 1 : 0;
          const avail = linesPerPage - usedLines - partSpace - cueHeaderLines;
          const remaining = wrapped.length - offset;

          if (remaining <= avail || avail < 3) {
            // Put entire remainder cleanly (push page first if even 2 lines don't fit)
            if (remaining > avail && currentPageBlocks.length > 0) {
              pushPage();
              continue;
            }
            const slice = wrapped.slice(offset);
            currentPageBlocks.push({
              ...single,
              spaceBeforeLines:
                currentPageBlocks.length === 0 ? 0 : partSpace,
              linesCount: slice.length + cueHeaderLines,
              sliceText: slice.join("\n"),
              isSplitStart: false,
              isSplitContinuation: !isFirst,
              continuedCharacterCue: !isFirst ? cueName : undefined,
            });
            usedLines +=
              (currentPageBlocks.length === 1 ? 0 : partSpace) +
              slice.length +
              cueHeaderLines;
            break;
          }

          let take = Math.max(2, avail - 1);
          if (remaining - take < 2) {
            take = Math.max(2, remaining - 2);
          }
          const slice = wrapped.slice(offset, offset + take);
          currentPageBlocks.push({
            ...single,
            spaceBeforeLines: currentPageBlocks.length === 0 ? 0 : partSpace,
            linesCount: slice.length + cueHeaderLines + 1,
            sliceText: slice.join("\n"),
            isSplitStart: isFirst,
            isSplitContinuation: !isFirst,
            moreMarker: moreLabel,
            continuedCharacterCue: !isFirst ? cueName : undefined,
          });
          usedLines += partSpace + slice.length + cueHeaderLines + 1;
          offset += take;
          partIndex += 1;
          pushPage();
        }
        continue;
      }
    }

    if (
      currentPageBlocks.length > 0 &&
      usedLines + neededLines + extraRequiredLines > linesPerPage
    ) {
      pushPage();
    }

    const spaceOnThisPage =
      currentPageBlocks.length === 0 ? 0 : single.spaceBeforeLines;
    currentPageBlocks.push({
      ...single,
      spaceBeforeLines: spaceOnThisPage,
    });
    usedLines += spaceOnThisPage + single.linesCount;
  }

  if (currentPageBlocks.length > 0 || pages.length === 0) {
    pushPage();
  }

  const pageCount = pages.length;
  const estimatedRuntimeMin = Number(
    (pageCount * settings.minutesPerPageEstimate).toFixed(1)
  );

  return {
    pages,
    pageCount,
    wordCount,
    sceneCount,
    estimatedRuntimeMin,
    linesPerPage,
    printableWidthIn,
    printableHeightIn,
  };
}
