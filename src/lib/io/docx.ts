import {
  AlignmentType,
  convertInchesToTwip,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import mammoth from "mammoth";
import type { FontFamily } from "@/lib/domain/enums";
import { getElementGeometry } from "@/lib/screenplay/formatting";
import { getPaperDimensionsIn } from "@/lib/screenplay/pagination";
import {
  parsePastedTextToElements,
  type ParsedElementDraft,
} from "@/lib/screenplay/parser";
import type {
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "@/lib/screenplay/types";
import type { ExportTextSection } from "./txt";

function resolveDocxFontName(fontFamily: FontFamily): string {
  if (fontFamily === "times_new_roman") return "Times New Roman";
  if (fontFamily === "inter") return "Calibri";
  return "Courier New";
}

export async function exportScreenplayToDocx(params: {
  title: string;
  author?: string;
  elements: ClientScriptElement[];
  settings: ScreenplaySettingsResolved;
}): Promise<Buffer> {
  const paper = getPaperDimensionsIn(params.settings.paperSize);
  const margins = params.settings.margins;
  const fontSizeHalfPt = (params.settings.fontSizePt || 12) * 2;
  const docxFont = resolveDocxFontName(params.settings.fontFamily);

  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 2400, after: 240 },
      children: [
        new TextRun({
          text: params.title.toUpperCase(),
          bold: true,
          font: docxFont,
          size: 32,
        }),
      ],
    }),
    ...(params.author
      ? [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 3600 },
            children: [
              new TextRun({
                text: `Written by ${params.author}`,
                font: docxFont,
                size: fontSizeHalfPt,
              }),
            ],
          }),
        ]
      : []),
  ];

  for (const el of params.elements) {
    const geo = getElementGeometry(el.type, params.settings);
    const text = geo.uppercase ? el.content.toUpperCase() : el.content;
    const textLines = text.split(/\r?\n/);

    children.push(
      new Paragraph({
        alignment:
          geo.textAlign === "right"
            ? AlignmentType.RIGHT
            : AlignmentType.LEFT,
        indent: {
          left: convertInchesToTwip(geo.marginLeftIn),
          right: convertInchesToTwip(geo.marginRightIn),
        },
        spacing: {
          before: geo.spaceBeforeLines * 200,
          after: 0,
          line: Math.round(240 * Math.max(1.0, params.settings.lineHeight)),
        },
        children: textLines.map(
          (line, idx) =>
            new TextRun({
              text: line,
              break: idx > 0 ? 1 : undefined,
              font: docxFont,
              size: fontSizeHalfPt,
              bold: geo.bold,
              italics: geo.italic,
            })
        ),
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertInchesToTwip(paper.widthIn),
              height: convertInchesToTwip(paper.heightIn),
            },
            margin: {
              top: convertInchesToTwip(margins.topIn),
              bottom: convertInchesToTwip(margins.bottomIn),
              left: convertInchesToTwip(margins.leftIn),
              right: convertInchesToTwip(margins.rightIn),
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

export async function exportSectionsToDocx(params: {
  title: string;
  sections: ExportTextSection[];
}): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 320 },
      children: [new TextRun({ text: params.title, bold: true })],
    }),
  ];

  for (const sec of params.sections) {
    if (!sec.body.trim()) continue;
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 120 },
        children: [new TextRun({ text: sec.heading, bold: true })],
      })
    );
    for (const line of sec.body.split(/\r?\n/)) {
      children.push(
        new Paragraph({
          spacing: { after: 80 },
          children: [new TextRun({ text: line })],
        })
      );
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBuffer(doc);
}

export async function parseDocxToElements(
  buffer: Buffer
): Promise<ParsedElementDraft[]> {
  const { value } = await mammoth.extractRawText({ buffer });
  return parsePastedTextToElements(value || "");
}
