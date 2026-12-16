import { XMLParser } from "fast-xml-parser";
import type { ScriptElementType } from "@shared/domain/enums";
import type {
  ClientScriptElement,
  ParsedElementDraft,
} from "@shared/domain/screenplay";

const ELEMENT_TO_FDX_TYPE: Record<ScriptElementType, string> = {
  scene_heading: "Scene Heading",
  action: "Action",
  character: "Character",
  dialogue: "Dialogue",
  parenthetical: "Parenthetical",
  transition: "Transition",
  shot: "Shot",
  general: "General",
  director_note: "General",
  custom: "General",
};

const FDX_TYPE_TO_ELEMENT: Record<string, ScriptElementType> = {
  "Scene Heading": "scene_heading",
  Action: "action",
  Character: "character",
  Dialogue: "dialogue",
  Parenthetical: "parenthetical",
  Transition: "transition",
  Shot: "shot",
  General: "general",
};

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function serializeFdxParagraph(el: ClientScriptElement, indent = "    "): string {
  const fdxType = ELEMENT_TO_FDX_TYPE[el.type] || "Action";
  const labelAttr =
    el.type === "director_note" || el.type === "custom"
      ? ` Label="${el.type}"`
      : "";
  const textVal =
    el.type === "scene_heading" ||
    el.type === "character" ||
    el.type === "transition"
      ? el.content.toUpperCase()
      : el.content;
  return `${indent}<Paragraph Type="${fdxType}"${labelAttr}>\n${indent}  <Text>${escapeXml(textVal)}</Text>\n${indent}</Paragraph>`;
}

export function exportScreenplayToFdx(params: {
  title: string;
  elements: ClientScriptElement[];
}): string {
  const paragraphXml: string[] = [];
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
        const inner = [...left, ...right]
          .map((item) => serializeFdxParagraph(item, "        "))
          .join("\n");
        paragraphXml.push(
          `    <Paragraph>\n      <DualDialogue>\n${inner}\n      </DualDialogue>\n    </Paragraph>`
        );
        i = j;
        continue;
      }
    }

    paragraphXml.push(serializeFdxParagraph(el, "    "));
    i += 1;
  }

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    `<FinalDraft DocumentType="Script" Template="No" Version="1" Title="${escapeXml(params.title)}">`,
    `  <HeaderAndFooter FooterFirstPage="Yes" FooterVisible="Yes" HeaderFirstPage="No" HeaderVisible="Yes" StartingPage="1"/>`,
    "  <Content>",
    paragraphXml.join("\n"),
    "  </Content>",
    "</FinalDraft>",
    "",
  ].join("\n");
}

function extractTextRuns(node: unknown): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractTextRuns).join("");
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if ("#text" in obj) return String(obj["#text"] ?? "");
  }
  return "";
}

function parseSingleParagraphRecord(
  rec: Record<string, unknown>
): ParsedElementDraft | null {
  const rawType = String(rec["@_Type"] ?? "Action");
  const rawLabel = String(rec["@_Label"] ?? "");
  const type: ScriptElementType =
    rawLabel === "director_note"
      ? "director_note"
      : rawLabel === "custom"
        ? "custom"
        : FDX_TYPE_TO_ELEMENT[rawType] ?? "action";
  const textVal = extractTextRuns(rec.Text).trim();
  if (!textVal) return null;
  return { type, content: textVal };
}

export function parseFdxToElements(xmlText: string): ParsedElementDraft[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: false,
    parseTagValue: false,
  });

  const parsed = parser.parse(xmlText) as {
    FinalDraft?: {
      Content?: {
        Paragraph?: unknown;
      };
    };
  };

  const rawParagraphs = parsed?.FinalDraft?.Content?.Paragraph;
  if (!rawParagraphs) {
    throw new Error("INVALID_FDX_STRUCTURE");
  }

  const list = Array.isArray(rawParagraphs) ? rawParagraphs : [rawParagraphs];
  const out: ParsedElementDraft[] = [];
  let nextDualGroupSeq = 1;

  for (const p of list) {
    if (!p || typeof p !== "object") continue;
    const rec = p as Record<string, unknown>;

    if (rec.DualDialogue && typeof rec.DualDialogue === "object") {
      const dd = rec.DualDialogue as Record<string, unknown>;
      const ddParas = dd.Paragraph;
      const ddList = Array.isArray(ddParas)
        ? ddParas
        : ddParas
          ? [ddParas]
          : [];
      const groupSeq = nextDualGroupSeq;
      nextDualGroupSeq += 1;

      let charCount = 0;
      for (const item of ddList) {
        if (!item || typeof item !== "object") continue;
        const draft = parseSingleParagraphRecord(item as Record<string, unknown>);
        if (!draft) continue;
        if (draft.type === "character") {
          charCount += 1;
        }
        const side = charCount <= 1 ? "left" : "right";
        out.push({
          ...draft,
          dualDialogueGroup: groupSeq,
          dualDialogueSide: side,
        });
      }
      continue;
    }

    const single = parseSingleParagraphRecord(rec);
    if (single) {
      out.push(single);
    }
  }

  return out;
}
