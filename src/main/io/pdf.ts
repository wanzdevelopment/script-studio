import fs from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { extractText } from "unpdf";
import type { FontFamily, ScriptElementType } from "@shared/domain/enums";
import {
  getDualDialogueColumnGeometry,
  getElementGeometry,
  getLineHeightPt,
  getPaperDimensionsIn,
  hasExtendedDiacritics,
  paginateScreenplay,
  parsePastedTextToElements,
  wrapTextToLines,
  type ClientScriptElement,
  type PaginatedDualDialogueBlock,
  type PaginatedSingleBlock,
  type ParsedElementDraft,
  type ScreenplaySettingsResolved,
} from "@shared/domain/screenplay";
import { resolveBundledFontsDir } from "@main/filesystem/font-resolver";
import type { ExportTextSection } from "./txt";

const PT_PER_INCH = 72;

interface FontFileSet {
  regular: string;
  bold: string;
  italic: string;
  boldItalic: string;
}

function getBundledFontFiles(
  fontFamily: FontFamily,
  preferVietnameseUnicode: boolean
): FontFileSet {
  if (fontFamily === "times_new_roman") {
    return {
      regular: "NotoSerif-Regular.ttf",
      bold: "NotoSerif-Bold.ttf",
      italic: "NotoSerif-Italic.ttf",
      boldItalic: "NotoSerif-Bold.ttf",
    };
  }

  if (fontFamily === "inter") {
    return {
      regular: "Inter-Regular.ttf",
      bold: "Inter-Bold.ttf",
      italic: "Inter-600.ttf",
      boldItalic: "Inter-Bold.ttf",
    };
  }

  if (
    preferVietnameseUnicode ||
    fontFamily === "ibm_plex_mono" ||
    fontFamily === "courier_new"
  ) {
    return {
      regular: "IBMPlexMono-Regular.ttf",
      bold: "IBMPlexMono-Bold.ttf",
      italic: "IBMPlexMono-Italic.ttf",
      boldItalic: "IBMPlexMono-BoldItalic.ttf",
    };
  }

  return {
    regular: "CourierPrime-Regular.ttf",
    bold: "CourierPrime-Bold.ttf",
    italic: "CourierPrime-Italic.ttf",
    boldItalic: "CourierPrime-BoldItalic.ttf",
  };
}

async function embedBundledFonts(
  pdfDoc: PDFDocument,
  fontFamily: FontFamily,
  preferVietnameseUnicode: boolean
): Promise<{
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}> {
  const fontsDir = resolveBundledFontsDir();
  const files = getBundledFontFiles(fontFamily, preferVietnameseUnicode);
  const load = (fileName: string): Uint8Array => {
    const fullPath = path.join(fontsDir, fileName);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Bundled font not found: ${fullPath}`);
    }
    return fs.readFileSync(fullPath);
  };

  pdfDoc.registerFontkit(fontkit);
  const regular = await pdfDoc.embedFont(load(files.regular));
  const bold = await pdfDoc.embedFont(load(files.bold));
  const italic = await pdfDoc.embedFont(load(files.italic));
  const boldItalic = await pdfDoc.embedFont(load(files.boldItalic));

  return { regular, bold, italic, boldItalic };
}

function wrapTextByFontWidth(
  text: string,
  font: PDFFont,
  fontSizePt: number,
  maxWidthPt: number
): string[] {
  const safeMax = Math.max(40, maxWidthPt);
  const paragraphs = (text || "").split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSizePt) <= safeMax) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [""];
}

function selectFont(
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont },
  bold: boolean,
  italic: boolean
): PDFFont {
  if (bold && italic) return fonts.boldItalic;
  if (bold) return fonts.bold;
  if (italic) return fonts.italic;
  return fonts.regular;
}

export async function exportScreenplayToPdf(params: {
  title: string;
  author?: string;
  elements: ClientScriptElement[];
  settings: ScreenplaySettingsResolved;
  sceneNumberBySceneId?: Record<string, string>;
  includeTitlePage?: boolean;
}): Promise<{ buffer: Buffer; pageCount: number }> {
  const { settings, elements } = params;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(params.title);
  if (params.author) pdfDoc.setAuthor(params.author);
  pdfDoc.setCreator("Script Studio Desktop");

  const hasVnChars =
    hasExtendedDiacritics(params.title) ||
    Boolean(params.author && hasExtendedDiacritics(params.author)) ||
    settings.formatStandard === "vietnamese_custom" ||
    elements.some((el) => hasExtendedDiacritics(el.content));

  const fonts = await embedBundledFonts(pdfDoc, settings.fontFamily, hasVnChars);

  const paper = getPaperDimensionsIn(settings.paperSize);
  const pageWidthPt = paper.widthIn * PT_PER_INCH;
  const pageHeightPt = paper.heightIn * PT_PER_INCH;
  const leftMarginPt = settings.margins.leftIn * PT_PER_INCH;
  const rightMarginPt = settings.margins.rightIn * PT_PER_INCH;
  const topMarginPt = settings.margins.topIn * PT_PER_INCH;
  const printableWidthPt = pageWidthPt - leftMarginPt - rightMarginPt;
  const lineHeightPt = getLineHeightPt(settings);
  const fontSizePt = settings.fontSizePt;

  // Optional Title Page
  if (params.includeTitlePage !== false) {
    const titlePage = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
    const titleUpper = params.title.toUpperCase();
    const titleLines = wrapTextByFontWidth(
      titleUpper,
      fonts.bold,
      16,
      printableWidthPt - 72
    );
    let ty = pageHeightPt * 0.62;
    for (const tl of titleLines) {
      const tw = fonts.bold.widthOfTextAtSize(tl, 16);
      titlePage.drawText(tl, {
        x: (pageWidthPt - tw) / 2,
        y: ty,
        size: 16,
        font: fonts.bold,
        color: rgb(0.08, 0.08, 0.08),
      });
      ty -= 24;
    }
    if (params.author?.trim()) {
      const credit = "Written by";
      const cw = fonts.regular.widthOfTextAtSize(credit, fontSizePt);
      titlePage.drawText(credit, {
        x: (pageWidthPt - cw) / 2,
        y: ty - 16,
        size: fontSizePt,
        font: fonts.regular,
        color: rgb(0.15, 0.15, 0.15),
      });
      const aw = fonts.regular.widthOfTextAtSize(params.author.trim(), fontSizePt);
      titlePage.drawText(params.author.trim(), {
        x: (pageWidthPt - aw) / 2,
        y: ty - 34,
        size: fontSizePt,
        font: fonts.regular,
        color: rgb(0.1, 0.1, 0.1),
      });
    }
  }

  const pagination = paginateScreenplay(
    elements,
    settings,
    params.sceneNumberBySceneId
  );

  for (const p of pagination.pages) {
    const page = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
    let y = pageHeightPt - topMarginPt - fontSizePt;

    // Standard screenplay page number from page 2+ top-right
    if (p.pageNumber > 1) {
      const pageLabel = `${p.pageNumber}.`;
      const pw = fonts.regular.widthOfTextAtSize(pageLabel, 11);
      page.drawText(pageLabel, {
        x: pageWidthPt - rightMarginPt - pw,
        y: pageHeightPt - Math.max(24, topMarginPt * 0.55),
        size: 11,
        font: fonts.regular,
        color: rgb(0.25, 0.25, 0.25),
      });
    }

    for (const block of p.blocks) {
      y -= block.spaceBeforeLines * lineHeightPt;

      if (block.kind === "dual_dialogue") {
        y = drawDualDialoguePdfBlock(
          page,
          block,
          settings,
          fonts,
          leftMarginPt,
          printableWidthPt,
          lineHeightPt,
          fontSizePt,
          y
        );
        continue;
      }

      y = drawSinglePdfBlock(
        page,
        block,
        settings,
        fonts,
        pageWidthPt,
        leftMarginPt,
        rightMarginPt,
        printableWidthPt,
        lineHeightPt,
        fontSizePt,
        y
      );
    }
  }

  const bytes = await pdfDoc.save();
  return { buffer: Buffer.from(bytes), pageCount: pagination.pageCount };
}

function drawSinglePdfBlock(
  page: ReturnType<PDFDocument["addPage"]>,
  block: PaginatedSingleBlock,
  settings: ScreenplaySettingsResolved,
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont },
  pageWidthPt: number,
  leftMarginPt: number,
  rightMarginPt: number,
  printableWidthPt: number,
  lineHeightPt: number,
  fontSizePt: number,
  startY: number
): number {
  const el = block.element;
  const geo = getElementGeometry(el.type, settings);
  const blockFont = selectFont(fonts, geo.bold, geo.italic);
  let y = startY;

  const blockLeftPt = leftMarginPt + geo.marginLeftIn * PT_PER_INCH;
  const blockWidthPt = Math.max(
    1.5 * PT_PER_INCH,
    printableWidthPt - (geo.marginLeftIn + geo.marginRightIn) * PT_PER_INCH
  );

  // Scene numbers on both margins
  if (el.type === "scene_heading" && block.sceneNumberDisplay) {
    const numStr = block.sceneNumberDisplay;
    const nw = fonts.bold.widthOfTextAtSize(numStr, fontSizePt);
    page.drawText(numStr, {
      x: Math.max(18, leftMarginPt - 18 - nw),
      y,
      size: fontSizePt,
      font: fonts.bold,
      color: rgb(0.25, 0.25, 0.25),
    });
    page.drawText(numStr, {
      x: Math.min(pageWidthPt - 28, pageWidthPt - rightMarginPt + 12),
      y,
      size: fontSizePt,
      font: fonts.bold,
      color: rgb(0.25, 0.25, 0.25),
    });
  }

  // Continuation header CHARACTER (CONT'D)
  if (block.continuedCharacterCue) {
    page.drawText(block.continuedCharacterCue.toUpperCase(), {
      x: leftMarginPt + 2.0 * PT_PER_INCH,
      y,
      size: fontSizePt,
      font: fonts.regular,
      color: rgb(0.15, 0.15, 0.15),
    });
    y -= lineHeightPt;
  }

  const rawText = block.sliceText !== undefined ? block.sliceText : el.content;
  const displayText = geo.uppercase ? rawText.toUpperCase() : rawText;
  const lines = wrapTextByFontWidth(
    displayText,
    blockFont,
    fontSizePt,
    blockWidthPt
  );

  lines.forEach((line, lineIdx) => {
    if (lineIdx === 0 && el.revisionMarked) {
      page.drawText("*", {
        x: pageWidthPt - rightMarginPt + 4,
        y,
        size: fontSizePt,
        font: fonts.bold,
        color: rgb(0.15, 0.25, 0.55),
      });
    }
    if (line) {
      let drawX = blockLeftPt;
      if (geo.textAlign === "right") {
        const lw = blockFont.widthOfTextAtSize(line, fontSizePt);
        drawX = leftMarginPt + printableWidthPt - lw;
      } else if (geo.textAlign === "center") {
        const lw = blockFont.widthOfTextAtSize(line, fontSizePt);
        drawX = blockLeftPt + Math.max(0, (blockWidthPt - lw) / 2);
      }
      page.drawText(line, {
        x: drawX,
        y,
        size: fontSizePt,
        font: blockFont,
        color: geo.italic ? rgb(0.32, 0.32, 0.32) : rgb(0.08, 0.08, 0.08),
      });
    }
    y -= lineHeightPt;
  });

  if (block.moreMarker) {
    const mw = fonts.regular.widthOfTextAtSize(block.moreMarker, fontSizePt);
    page.drawText(block.moreMarker, {
      x: blockLeftPt + Math.max(0, (blockWidthPt - mw) / 2),
      y,
      size: fontSizePt,
      font: fonts.regular,
      color: rgb(0.25, 0.25, 0.25),
    });
    y -= lineHeightPt;
  }

  return y;
}

function drawDualDialoguePdfBlock(
  page: ReturnType<PDFDocument["addPage"]>,
  block: PaginatedDualDialogueBlock,
  settings: ScreenplaySettingsResolved,
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont },
  leftMarginPt: number,
  printableWidthPt: number,
  lineHeightPt: number,
  fontSizePt: number,
  startY: number
): number {
  const gapPt = 0.35 * PT_PER_INCH;
  const colWidthPt = (printableWidthPt - gapPt) / 2;

  const renderColumn = (
    items: PaginatedDualDialogueBlock["left"],
    colStartX: number
  ): number => {
    let colY = startY;
    for (const item of items) {
      colY -= item.spaceBeforeLines * lineHeightPt;
      const geo = getDualDialogueColumnGeometry(item.element.type, settings);
      const font = selectFont(fonts, geo.bold, geo.italic);
      const x = colStartX + geo.marginLeftIn * PT_PER_INCH;
      const avail = Math.max(
        1.2 * PT_PER_INCH,
        colWidthPt - (geo.marginLeftIn + geo.marginRightIn) * PT_PER_INCH
      );
      const text = geo.uppercase
        ? item.element.content.toUpperCase()
        : item.element.content;
      const lines = wrapTextByFontWidth(text, font, fontSizePt, avail);
      for (const line of lines) {
        if (line) {
          let drawX = x;
          if (geo.textAlign === "center") {
            const lw = font.widthOfTextAtSize(line, fontSizePt);
            drawX = colStartX + Math.max(0, (colWidthPt - lw) / 2);
          }
          page.drawText(line, {
            x: drawX,
            y: colY,
            size: fontSizePt,
            font,
            color: rgb(0.08, 0.08, 0.08),
          });
        }
        colY -= lineHeightPt;
      }
    }
    return colY;
  };

  const endLeftY = renderColumn(block.left, leftMarginPt);
  const endRightY = renderColumn(
    block.right,
    leftMarginPt + colWidthPt + gapPt
  );
  return Math.min(endLeftY, endRightY);
}

export async function exportSectionsToPdf(params: {
  title: string;
  sections: ExportTextSection[];
}): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(params.title);
  pdfDoc.setCreator("Script Studio Desktop");

  const fonts = await embedBundledFonts(pdfDoc, "inter", true);

  const pageWidthPt = 595.28; // A4
  const pageHeightPt = 841.89;
  const margin = 52;
  const maxWidth = pageWidthPt - margin * 2;

  let page = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
  let y = pageHeightPt - margin;

  const ensureSpace = (neededPt: number) => {
    if (y - neededPt < margin) {
      page = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
      y = pageHeightPt - margin;
    }
  };

  const titleLines = wrapTextToLines(params.title, 62);
  for (const tl of titleLines) {
    ensureSpace(22);
    page.drawText(tl, {
      x: margin,
      y,
      size: 16,
      font: fonts.bold,
      color: rgb(0.1, 0.1, 0.1),
    });
    y -= 22;
  }
  y -= 8;

  for (const sec of params.sections) {
    if (!sec.body.trim()) continue;
    ensureSpace(24);
    for (const hl of wrapTextByFontWidth(sec.heading, fonts.bold, 11.5, maxWidth)) {
      ensureSpace(16);
      page.drawText(hl, {
        x: margin,
        y,
        size: 11.5,
        font: fonts.bold,
        color: rgb(0.12, 0.22, 0.37),
      });
      y -= 16;
    }

    for (const bl of wrapTextByFontWidth(sec.body, fonts.regular, 10, maxWidth)) {
      ensureSpace(14);
      if (bl) {
        page.drawText(bl, {
          x: margin,
          y,
          size: 10,
          font: fonts.regular,
          color: rgb(0.15, 0.15, 0.15),
        });
      }
      y -= 14;
    }
    y -= 10;
  }

  return Buffer.from(await pdfDoc.save());
}

export async function extractPdfTextToElements(buffer: Buffer): Promise<{
  elements: ParsedElementDraft[];
  warning: string;
}> {
  const result = await extractText(new Uint8Array(buffer), {
    mergePages: true,
  });
  const rawText = Array.isArray(result.text)
    ? result.text.join("\n")
    : String(result.text || "");

  const elements: ParsedElementDraft[] = parsePastedTextToElements(rawText).map(
    (d) => ({
      ...d,
      type: d.type as ScriptElementType,
    })
  );
  return {
    elements,
    warning: "PDF_PARTIAL_EXTRACTION",
  };
}
