import { getElementGeometry, getLineHeightPt } from "./formatting";
import type {
  ClientScriptElement,
  PaginatedElement,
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

function estimateLinesForElement(
  el: ClientScriptElement,
  printableWidthIn: number,
  settings: ScreenplaySettingsResolved
): number {
  const geo = getElementGeometry(el.type, settings);
  const blockWidthIn = Math.max(
    1.5,
    printableWidthIn - geo.marginLeftIn - geo.marginRightIn
  );
  // Courier 12pt = ~10 chars per inch; scale proportionally for font family & size
  const charsPerInch =
    (12 / Math.max(8, settings.fontSizePt)) *
    getBaseCharsPerInchAt12Pt(settings.fontFamily);
  const maxCharsPerLine = Math.max(12, Math.floor(blockWidthIn * charsPerInch));

  const paragraphs = (el.content || "").split(/\r?\n/);
  let totalLines = 0;
  for (const para of paragraphs) {
    if (!para) {
      totalLines += 1;
      continue;
    }
    const words = para.split(/\s+/);
    let currentLen = 0;
    let lines = 1;
    for (const w of words) {
      if (currentLen === 0) {
        currentLen = w.length;
      } else if (currentLen + 1 + w.length <= maxCharsPerLine) {
        currentLen += 1 + w.length;
      } else {
        lines += 1;
        currentLen = w.length;
      }
      if (w.length > maxCharsPerLine) {
        lines += Math.floor((w.length - 1) / maxCharsPerLine);
        currentLen = w.length % maxCharsPerLine || maxCharsPerLine;
      }
    }
    totalLines += lines;
  }

  return Math.max(1, totalLines);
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

  // Unified line height matching browser DOM and PDF export exactly
  const singleLineHeightIn = getLineHeightPt(settings) / 72;
  const linesPerPage = Math.max(
    24,
    Math.floor(printableHeightIn / singleLineHeightIn)
  );

  let wordCount = 0;
  let sceneCount = 0;

  // Precompute line metrics + scene numbers
  const measured: PaginatedElement[] = elements.map((el) => {
    const trimmed = el.content.trim();
    if (trimmed) {
      wordCount += trimmed.split(/\s+/).length;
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
    }

    const geo = getElementGeometry(el.type, settings);
    return {
      element: el,
      linesCount: estimateLinesForElement(el, printableWidthIn, settings),
      spaceBeforeLines: geo.spaceBeforeLines,
      sceneNumberDisplay,
    };
  });

  const pages: ScreenplayPage[] = [];
  let currentPageElements: PaginatedElement[] = [];
  let usedLines = 0;

  const pushPage = () => {
    pages.push({
      pageNumber: pages.length + 1,
      elements: currentPageElements,
    });
    currentPageElements = [];
    usedLines = 0;
  };

  for (let i = 0; i < measured.length; i += 1) {
    const item = measured[i];
    const effectiveSpaceBefore =
      currentPageElements.length === 0 ? 0 : item.spaceBeforeLines;
    const neededLines = effectiveSpaceBefore + item.linesCount;

    // Lookahead protection against orphaned scene_heading, character, or parenthetical
    let extraRequiredLines = 0;
    if (item.element.type === "scene_heading" && i + 1 < measured.length) {
      const next = measured[i + 1];
      extraRequiredLines =
        next.spaceBeforeLines + Math.min(next.linesCount, linesPerPage - 4);
    } else if (item.element.type === "character" && i + 1 < measured.length) {
      const next = measured[i + 1];
      if (
        next.element.type === "parenthetical" &&
        i + 2 < measured.length
      ) {
        const afterParen = measured[i + 2];
        extraRequiredLines =
          next.spaceBeforeLines +
          next.linesCount +
          afterParen.spaceBeforeLines +
          Math.min(afterParen.linesCount, linesPerPage - 4);
      } else {
        extraRequiredLines =
          next.spaceBeforeLines + Math.min(next.linesCount, linesPerPage - 4);
      }
    } else if (
      item.element.type === "parenthetical" &&
      i + 1 < measured.length
    ) {
      const next = measured[i + 1];
      extraRequiredLines =
        next.spaceBeforeLines + Math.min(next.linesCount, linesPerPage - 4);
    }

    if (
      currentPageElements.length > 0 &&
      usedLines + neededLines + extraRequiredLines > linesPerPage
    ) {
      pushPage();
    }

    const spaceOnThisPage =
      currentPageElements.length === 0 ? 0 : item.spaceBeforeLines;
    currentPageElements.push({
      ...item,
      spaceBeforeLines: spaceOnThisPage,
    });
    usedLines += spaceOnThisPage + item.linesCount;
  }

  if (currentPageElements.length > 0 || pages.length === 0) {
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
  };
}
