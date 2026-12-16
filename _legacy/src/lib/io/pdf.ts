import fs from "node:fs";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import { extractText } from "unpdf";
import type { FontFamily } from "@/lib/domain/enums";
import {
  getElementGeometry,
  getLineHeightPt,
} from "@/lib/screenplay/formatting";
import {
  getPaperDimensionsIn,
  paginateScreenplay,
} from "@/lib/screenplay/pagination";
import {
  parsePastedTextToElements,
  type ParsedElementDraft,
} from "@/lib/screenplay/parser";
import type {
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "@/lib/screenplay/types";
import type { ExportTextSection } from "./txt";

const MONO_REGULAR_CANDIDATES = [
  "C:\\Windows\\Fonts\\cour.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
];
const MONO_BOLD_CANDIDATES = [
  "C:\\Windows\\Fonts\\courbd.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
];
const MONO_ITALIC_CANDIDATES = [
  "C:\\Windows\\Fonts\\couri.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Oblique.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationMono-Italic.ttf",
];

const SERIF_REGULAR_CANDIDATES = [
  "C:\\Windows\\Fonts\\times.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
];
const SERIF_BOLD_CANDIDATES = [
  "C:\\Windows\\Fonts\\timesbd.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
];
const SERIF_ITALIC_CANDIDATES = [
  "C:\\Windows\\Fonts\\timesi.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf",
];

const SANS_REGULAR_CANDIDATES = [
  "C:\\Windows\\Fonts\\segoeui.ttf",
  "C:\\Windows\\Fonts\\arial.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
];
const SANS_BOLD_CANDIDATES = [
  "C:\\Windows\\Fonts\\segoeuib.ttf",
  "C:\\Windows\\Fonts\\arialbd.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
];
const SANS_ITALIC_CANDIDATES = [
  "C:\\Windows\\Fonts\\segoeuii.ttf",
  "C:\\Windows\\Fonts\\ariali.ttf",
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
  "/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf",
];

function findFirstExistingPath(paths: string[]): string | null {
  for (const p of paths) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

async function embedFonts(
  pdfDoc: PDFDocument,
  fontFamily: FontFamily = "courier_prime"
): Promise<{
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  supportsUnicode: boolean;
}> {
  const candidates =
    fontFamily === "times_new_roman"
      ? {
          reg: SERIF_REGULAR_CANDIDATES,
          bold: SERIF_BOLD_CANDIDATES,
          italic: SERIF_ITALIC_CANDIDATES,
          fallbackReg: StandardFonts.TimesRoman,
          fallbackBold: StandardFonts.TimesRomanBold,
          fallbackItalic: StandardFonts.TimesRomanItalic,
        }
      : fontFamily === "inter"
        ? {
            reg: SANS_REGULAR_CANDIDATES,
            bold: SANS_BOLD_CANDIDATES,
            italic: SANS_ITALIC_CANDIDATES,
            fallbackReg: StandardFonts.Helvetica,
            fallbackBold: StandardFonts.HelveticaBold,
            fallbackItalic: StandardFonts.HelveticaOblique,
          }
        : {
            reg: MONO_REGULAR_CANDIDATES,
            bold: MONO_BOLD_CANDIDATES,
            italic: MONO_ITALIC_CANDIDATES,
            fallbackReg: StandardFonts.Courier,
            fallbackBold: StandardFonts.CourierBold,
            fallbackItalic: StandardFonts.CourierOblique,
          };

  const regPath = findFirstExistingPath(candidates.reg);
  if (regPath) {
    pdfDoc.registerFontkit(fontkit);
    const regular = await pdfDoc.embedFont(fs.readFileSync(regPath));
    const boldPath = findFirstExistingPath(candidates.bold);
    const italicPath = findFirstExistingPath(candidates.italic);
    const bold = boldPath
      ? await pdfDoc.embedFont(fs.readFileSync(boldPath))
      : regular;
    const italic = italicPath
      ? await pdfDoc.embedFont(fs.readFileSync(italicPath))
      : regular;
    return { regular, bold, italic, supportsUnicode: true };
  }

  const regular = await pdfDoc.embedFont(candidates.fallbackReg);
  const bold = await pdfDoc.embedFont(candidates.fallbackBold);
  const italic = await pdfDoc.embedFont(candidates.fallbackItalic);
  return { regular, bold, italic, supportsUnicode: false };
}

function safeDrawText(text: string, supportsUnicode: boolean): string {
  if (supportsUnicode) return text;
  // Fallback ASCII folding only when no Unicode TTF font is present
  return text
    .replaceAll("đ", "d")
    .replaceAll("Đ", "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function splitLongWordToFit(
  word: string,
  font: PDFFont,
  fontSize: number,
  maxWidthPt: number
): string[] {
  if (font.widthOfTextAtSize(word, fontSize) <= maxWidthPt) return [word];
  const chunks: string[] = [];
  let chunk = "";
  for (const ch of word) {
    const next = chunk + ch;
    if (chunk && font.widthOfTextAtSize(next, fontSize) > maxWidthPt) {
      chunks.push(chunk);
      chunk = ch;
    } else {
      chunk = next;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks.length > 0 ? chunks : [word];
}

function wrapTextToLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidthPt: number,
  supportsUnicode: boolean
): string[] {
  const safe = safeDrawText(text, supportsUnicode);
  const paragraphs = safe.split(/\r?\n/);
  const out: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    const rawWords = para.split(/\s+/);
    const words = rawWords.flatMap((w) =>
      splitLongWordToFit(w, font, fontSize, maxWidthPt)
    );
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidthPt) {
        current = candidate;
      } else {
        if (current) out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }

  return out.length > 0 ? out : [""];
}

export async function exportScreenplayToPdf(params: {
  title: string;
  author?: string;
  elements: ClientScriptElement[];
  settings: ScreenplaySettingsResolved;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(params.title);
  if (params.author) pdfDoc.setAuthor(params.author);

  const fonts = await embedFonts(pdfDoc, params.settings.fontFamily);
  const paperIn = getPaperDimensionsIn(params.settings.paperSize);
  const pageWidthPt = paperIn.widthIn * 72;
  const pageHeightPt = paperIn.heightIn * 72;

  const fontSize = params.settings.fontSizePt || 12;
  const lineStepPt = getLineHeightPt(params.settings);
  const margins = params.settings.margins;

  // Title Page
  const titlePage = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
  const titleText = safeDrawText(params.title.toUpperCase(), fonts.supportsUnicode);
  const titleWidth = fonts.bold.widthOfTextAtSize(titleText, 16);
  titlePage.drawText(titleText, {
    x: Math.max(72, (pageWidthPt - titleWidth) / 2),
    y: pageHeightPt * 0.58,
    size: 16,
    font: fonts.bold,
    color: rgb(0.1, 0.1, 0.1),
  });

  if (params.author) {
    const byLine = safeDrawText(`Written by ${params.author}`, fonts.supportsUnicode);
    const byWidth = fonts.regular.widthOfTextAtSize(byLine, 12);
    titlePage.drawText(byLine, {
      x: Math.max(72, (pageWidthPt - byWidth) / 2),
      y: pageHeightPt * 0.52,
      size: 12,
      font: fonts.regular,
      color: rgb(0.25, 0.25, 0.25),
    });
  }

  // Script Pages
  const pagination = paginateScreenplay(params.elements, params.settings);
  const leftMarginPt = margins.leftIn * 72;
  const rightMarginPt = margins.rightIn * 72;
  const topMarginPt = margins.topIn * 72;
  const bottomMarginPt = margins.bottomIn * 72;
  const printableWidthPt = Math.max(200, pageWidthPt - leftMarginPt - rightMarginPt);

  let renderedPageCount = 0;

  const startScriptPage = () => {
    renderedPageCount += 1;
    const p = pdfDoc.addPage([pageWidthPt, pageHeightPt]);
    if (renderedPageCount > 1) {
      const numLabel = `${renderedPageCount}.`;
      const numW = fonts.regular.widthOfTextAtSize(numLabel, 11);
      p.drawText(numLabel, {
        x: pageWidthPt - rightMarginPt - numW,
        y: pageHeightPt - Math.max(24, topMarginPt * 0.5),
        size: 11,
        font: fonts.regular,
        color: rgb(0.2, 0.2, 0.2),
      });
    }
    return p;
  };

  for (const paged of pagination.pages) {
    let page = startScriptPage();
    let cursorY = pageHeightPt - topMarginPt;

    for (const item of paged.elements) {
      cursorY -= item.spaceBeforeLines * lineStepPt;

      const geo = getElementGeometry(item.element.type, params.settings);
      const font = geo.bold
        ? fonts.bold
        : geo.italic
          ? fonts.italic
          : fonts.regular;

      const blockX = leftMarginPt + geo.marginLeftIn * 72;
      const blockWidthPt = Math.max(
        100,
        printableWidthPt - geo.marginLeftIn * 72 - geo.marginRightIn * 72
      );
      const rawText = geo.uppercase
        ? item.element.content.toUpperCase()
        : item.element.content;

      const lines = wrapTextToLines(
        rawText,
        font,
        fontSize,
        blockWidthPt,
        fonts.supportsUnicode
      );

      // Ensure scene number stays attached to the first line if spillover page is needed
      if (cursorY < bottomMarginPt) {
        page = startScriptPage();
        cursorY = pageHeightPt - topMarginPt;
      }

      // Draw scene numbers in left/right margins on scene_heading
      if (item.element.type === "scene_heading" && item.sceneNumberDisplay) {
        page.drawText(item.sceneNumberDisplay, {
          x: Math.max(28, leftMarginPt - 36),
          y: cursorY,
          size: fontSize,
          font: fonts.bold,
          color: rgb(0.2, 0.2, 0.2),
        });
        page.drawText(item.sceneNumberDisplay, {
          x: pageWidthPt - rightMarginPt + 12,
          y: cursorY,
          size: fontSize,
          font: fonts.bold,
          color: rgb(0.2, 0.2, 0.2),
        });
      }

      for (const line of lines) {
        if (cursorY < bottomMarginPt) {
          page = startScriptPage();
          cursorY = pageHeightPt - topMarginPt;
        }
        let drawX = blockX;
        if (geo.textAlign === "right") {
          const w = font.widthOfTextAtSize(line, fontSize);
          drawX = Math.max(blockX, pageWidthPt - rightMarginPt - w);
        }
        if (line) {
          page.drawText(line, {
            x: drawX,
            y: cursorY,
            size: fontSize,
            font,
            color: rgb(0.08, 0.08, 0.08),
          });
        }
        cursorY -= lineStepPt;
      }
    }
  }

  return pdfDoc.save();
}

export async function exportRichTextToPdf(params: {
  title: string;
  sections: ExportTextSection[];
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(params.title);
  const fonts = await embedFonts(pdfDoc);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 56;
  const maxWidth = pageWidth - margin * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const titleLines = wrapTextToLines(
    params.title,
    fonts.bold,
    15,
    maxWidth,
    fonts.supportsUnicode
  );
  for (const tl of titleLines) {
    page.drawText(tl, {
      x: margin,
      y,
      size: 15,
      font: fonts.bold,
      color: rgb(0.1, 0.1, 0.1),
    });
    y -= 20;
  }
  y -= 10;

  for (const sec of params.sections) {
    if (!sec.body.trim()) continue;
    ensureSpace(40);
    const headingLines = wrapTextToLines(
      sec.heading,
      fonts.bold,
      11,
      maxWidth,
      fonts.supportsUnicode
    );
    for (const hl of headingLines) {
      ensureSpace(16);
      page.drawText(hl, {
        x: margin,
        y,
        size: 11,
        font: fonts.bold,
        color: rgb(0.12, 0.22, 0.37),
      });
      y -= 15;
    }

    const bodyLines = wrapTextToLines(
      sec.body,
      fonts.regular,
      10,
      maxWidth,
      fonts.supportsUnicode
    );
    for (const bl of bodyLines) {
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

  return pdfDoc.save();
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

  const elements = parsePastedTextToElements(rawText);
  return {
    elements,
    warning: "PDF_PARTIAL_EXTRACTION",
  };
}
