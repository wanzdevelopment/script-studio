import {
  AlignmentType,
  BorderStyle,
  convertInchesToTwip,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import mammoth from "mammoth";
import type { FontFamily } from "@shared/domain/enums";
import {
  getDualDialogueColumnGeometry,
  getElementGeometry,
  getPaperDimensionsIn,
  parsePastedTextToElements,
  type ClientScriptElement,
  type ParsedElementDraft,
  type ScreenplaySettingsResolved,
} from "@shared/domain/screenplay";
import type { ExportTextSection } from "./txt";

function resolveDocxFontName(fontFamily: FontFamily): string {
  if (fontFamily === "times_new_roman") return "Noto Serif";
  if (fontFamily === "inter") return "Inter";
  if (fontFamily === "ibm_plex_mono") return "IBM Plex Mono";
  return "Courier New";
}

function makeParagraphForElement(
  el: ClientScriptElement,
  settings: ScreenplaySettingsResolved,
  docxFont: string,
  fontSizeHalfPt: number,
  inDualColumn = false
): Paragraph {
  const geo = inDualColumn
    ? getDualDialogueColumnGeometry(el.type, settings)
    : getElementGeometry(el.type, settings);
  const text = geo.uppercase ? el.content.toUpperCase() : el.content;
  const textLines = text.split(/\r?\n/);

  return new Paragraph({
    alignment:
      geo.textAlign === "right"
        ? AlignmentType.RIGHT
        : geo.textAlign === "center"
          ? AlignmentType.CENTER
          : AlignmentType.LEFT,
    indent: inDualColumn
      ? { left: convertInchesToTwip(geo.marginLeftIn) }
      : {
          left: convertInchesToTwip(geo.marginLeftIn),
          right: convertInchesToTwip(geo.marginRightIn),
        },
    spacing: {
      before: geo.spaceBeforeLines * 200,
      after: 0,
      line: Math.round(240 * Math.max(1.0, settings.lineHeight)),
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
  });
}

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: "auto",
};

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

  const children: Array<Paragraph | Table> = [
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

  let i = 0;
  while (i < params.elements.length) {
    const el = params.elements[i];
    const groupId = el.dualDialogueGroupId?.trim() || null;

    if (groupId) {
      let j = i;
      const group: ClientScriptElement[] = [];
      while (
        j < params.elements.length &&
        (params.elements[j].dualDialogueGroupId?.trim() || null) === groupId
      ) {
        group.push(params.elements[j]);
        j += 1;
      }

      const left = group.filter((g) => g.dualDialogueSide !== "right");
      const right = group.filter((g) => g.dualDialogueSide === "right");

      if (left.length > 0 && right.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: NO_BORDER,
              bottom: NO_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
              insideHorizontal: NO_BORDER,
              insideVertical: NO_BORDER,
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: left.map((item) =>
                      makeParagraphForElement(
                        item,
                        params.settings,
                        docxFont,
                        fontSizeHalfPt,
                        true
                      )
                    ),
                  }),
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: right.map((item) =>
                      makeParagraphForElement(
                        item,
                        params.settings,
                        docxFont,
                        fontSizeHalfPt,
                        true
                      )
                    ),
                  }),
                ],
              }),
            ],
          })
        );
        i = j;
        continue;
      }
    }

    children.push(
      makeParagraphForElement(
        el,
        params.settings,
        docxFont,
        fontSizeHalfPt,
        false
      )
    );
    i += 1;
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

  return Buffer.from(await Packer.toBuffer(doc));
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

  return Buffer.from(await Packer.toBuffer(doc));
}

export async function parseDocxToElements(
  buffer: Buffer
): Promise<ParsedElementDraft[]> {
  const { value } = await mammoth.extractRawText({ buffer });
  return parsePastedTextToElements(value || "");
}
