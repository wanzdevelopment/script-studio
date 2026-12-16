import { XMLParser } from "fast-xml-parser";
import type { ScriptElementType } from "@/lib/domain/enums";
import type { ParsedElementDraft } from "@/lib/screenplay/parser";
import type { ClientScriptElement } from "@/lib/screenplay/types";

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

export function exportScreenplayToFdx(params: {
  title: string;
  elements: ClientScriptElement[];
}): string {
  const paragraphs = params.elements
    .map((el) => {
      const fdxType = ELEMENT_TO_FDX_TYPE[el.type] || "Action";
      const labelAttr =
        el.type === "director_note" || el.type === "custom"
          ? ` Label="${el.type}"`
          : "";
      const textVal =
        el.type === "scene_heading" || el.type === "character" || el.type === "transition"
          ? el.content.toUpperCase()
          : el.content;
      return `    <Paragraph Type="${fdxType}"${labelAttr}>\n      <Text>${escapeXml(textVal)}</Text>\n    </Paragraph>`;
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="1">',
    `  <HeaderAndFooter FooterFirstPage="Yes" FooterVisible="Yes" HeaderFirstPage="No" HeaderVisible="Yes" StartingPage="1"/>`,
    "  <Content>",
    paragraphs,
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

  for (const p of list) {
    if (!p || typeof p !== "object") continue;
    const rec = p as Record<string, unknown>;
    const rawType = String(rec["@_Type"] ?? "Action");
    const rawLabel = String(rec["@_Label"] ?? "");
    const type: ScriptElementType =
      rawLabel === "director_note"
        ? "director_note"
        : rawLabel === "custom"
          ? "custom"
          : FDX_TYPE_TO_ELEMENT[rawType] ?? "action";
    const textVal = extractTextRuns(rec.Text).trim();
    if (!textVal) continue;
    out.push({ type, content: textVal });
  }

  return out;
}
