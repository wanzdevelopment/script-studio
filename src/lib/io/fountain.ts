import type { ScriptElementType } from "@/lib/domain/enums";
import type { ParsedElementDraft } from "@/lib/screenplay/parser";
import type { ClientScriptElement } from "@/lib/screenplay/types";

const STANDARD_SLUG_PREFIX_RE =
  /^(INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.?|INT\.|EXT\.)\s+/i;

export function exportScreenplayToFountain(params: {
  title: string;
  author?: string;
  elements: ClientScriptElement[];
}): string {
  const lines: string[] = [
    `Title: ${params.title}`,
    ...(params.author ? [`Author: ${params.author}`] : []),
    `Credit: Written by`,
    "",
  ];

  let prevType: ScriptElementType | null = null;

  for (const el of params.elements) {
    const content = el.content.trim();
    if (!content) continue;

    switch (el.type) {
      case "scene_heading": {
        if (prevType !== null) lines.push("");
        const upper = content.toUpperCase();
        // Force leading dot for non-English sluglines (e.g. NỘI., NGOẠI.) so Fountain parsers preserve Scene Heading
        lines.push(STANDARD_SLUG_PREFIX_RE.test(upper) ? upper : `.${upper}`);
        lines.push("");
        break;
      }
      case "action":
      case "general": {
        if (prevType && prevType !== "scene_heading") lines.push("");
        lines.push(content);
        break;
      }
      case "shot": {
        if (prevType && prevType !== "scene_heading") lines.push("");
        lines.push(`.${content.toUpperCase()}`);
        break;
      }
      case "character": {
        if (prevType !== null) lines.push("");
        lines.push(content.toUpperCase());
        break;
      }
      case "parenthetical": {
        const paren = content.startsWith("(") ? content : `(${content})`;
        lines.push(paren.endsWith(")") ? paren : `${paren})`);
        break;
      }
      case "dialogue": {
        lines.push(content);
        break;
      }
      case "transition": {
        if (prevType !== null) lines.push("");
        const upper = content.toUpperCase();
        lines.push(upper.endsWith("TO:") ? upper : `> ${upper}`);
        lines.push("");
        break;
      }
      case "director_note":
      case "custom": {
        if (prevType !== null) lines.push("");
        lines.push(`[[${content}]]`);
        break;
      }
    }

    prevType = el.type;
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function parseFountainToElements(
  rawText: string
): ParsedElementDraft[] {
  const text = rawText.replace(/\r\n/g, "\n");
  const lines = text.split("\n");

  // Skip optional Fountain title-page key:value header block at top
  let startIdx = 0;
  const titleKeyRe = /^[A-Za-z][A-Za-z\s]{0,30}:/;
  if (lines.length > 0 && titleKeyRe.test(lines[0])) {
    let i = 0;
    while (i < lines.length && lines[i].trim() !== "") {
      i += 1;
    }
    startIdx = i + 1;
  }

  const out: ParsedElementDraft[] = [];
  let inDialogue = false;

  const isSlugline = (s: string) =>
    /^(INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.?|INT\.|EXT\.|NỘI\/NGOẠI\.?|NỘI\.|NGOẠI\.)\s+/i.test(
      s
    );
  const isTransition = (s: string) =>
    /^(?:[A-ZÀ-Ỹ0-9\s]+TO:|FADE IN:|FADE OUT\.|CẮT SANG:|CHUYỂN CẢNH:)$/.test(
      s
    );

  for (let i = startIdx; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      inDialogue = false;
      continue;
    }

    // Boneyard / Note [[...]] -> director_note
    if (trimmed.startsWith("[[") && trimmed.endsWith("]]")) {
      out.push({
        type: "director_note",
        content: trimmed.slice(2, -2).trim(),
      });
      inDialogue = false;
      continue;
    }

    // Forced Scene Heading / Shot
    if (trimmed.startsWith(".") && !trimmed.startsWith("..")) {
      const inner = trimmed.slice(1).trim();
      const type: ScriptElementType =
        isSlugline(inner) ||
        inner.includes(" - ") ||
        /^(NỘI|NGOẠI)/i.test(inner)
          ? "scene_heading"
          : "shot";
      out.push({ type, content: inner });
      inDialogue = false;
      continue;
    }

    if (trimmed.startsWith("@")) {
      out.push({ type: "character", content: trimmed.slice(1).trim() });
      inDialogue = true;
      continue;
    }

    if (trimmed.startsWith(">") && !trimmed.endsWith("<")) {
      out.push({ type: "transition", content: trimmed.slice(1).trim() });
      inDialogue = false;
      continue;
    }

    if (isSlugline(trimmed)) {
      out.push({ type: "scene_heading", content: trimmed });
      inDialogue = false;
      continue;
    }

    if (isTransition(trimmed)) {
      out.push({ type: "transition", content: trimmed });
      inDialogue = false;
      continue;
    }

    if (inDialogue) {
      if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
        out.push({ type: "parenthetical", content: trimmed });
      } else {
        out.push({ type: "dialogue", content: trimmed });
      }
      continue;
    }

    const nextLine = lines[i + 1]?.trim();
    const lettersOnly = trimmed.replace(/[^A-Za-zÀ-ỹ]/g, "");
    if (
      nextLine &&
      lettersOnly.length > 0 &&
      trimmed === trimmed.toUpperCase() &&
      trimmed.length <= 48 &&
      !/[.!?]$/.test(trimmed)
    ) {
      out.push({ type: "character", content: trimmed });
      inDialogue = true;
      continue;
    }

    out.push({ type: "action", content: trimmed });
  }

  return out;
}
