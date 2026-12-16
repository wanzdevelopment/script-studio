import type { ScriptElementType } from "@shared/domain/enums";
import type {
  ClientScriptElement,
  ParsedElementDraft,
} from "@shared/domain/screenplay";

const STANDARD_SLUG_PREFIX_RE =
  /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.|EXT\.)\s+/i;

const ALL_SLUG_PREFIX_RE =
  /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.|EXT\.|NỘI\.?\/NGOẠI\.?|NGOẠI\.?\/NỘI\.?|NỘI\.|NGOẠI\.|NỘI\s+-|NGOẠI\s+-)\s+/i;

const TRANSITION_RE =
  /^(?:[A-ZÀ-Ỹ0-9\s]+TO:|FADE IN:|FADE OUT\.|FADE TO BLACK\.|CUT TO BLACK\.|CẮT SANG:|CHUYỂN CẢNH:|HẾT CẢNH\.?)$/;

function emitSingleFountainElement(
  el: ClientScriptElement,
  prevType: ScriptElementType | null,
  lines: string[],
  appendDualMarker = false
): ScriptElementType | null {
  const content = el.content.trim();
  if (!content && !appendDualMarker) return prevType;

  switch (el.type) {
    case "scene_heading": {
      if (prevType !== null) lines.push("");
      const upper = content.toUpperCase();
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
      const upper = content.toUpperCase();
      lines.push(appendDualMarker ? `${upper} ^` : upper);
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

  return el.type;
}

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
        for (const l of left) {
          prevType = emitSingleFountainElement(l, prevType, lines, false);
        }
        let markedRightCue = false;
        for (const r of right) {
          const mark = r.type === "character" && !markedRightCue;
          if (mark) markedRightCue = true;
          prevType = emitSingleFountainElement(r, prevType, lines, mark);
        }
        i = j;
        continue;
      }
    }

    prevType = emitSingleFountainElement(el, prevType, lines, false);
    i += 1;
  }

  return lines.join("\n").trimEnd() + "\n";
}

function tagPreviousDialogueLeft(
  out: ParsedElementDraft[],
  groupSeq: number
): void {
  for (let k = out.length - 1; k >= 0; k -= 1) {
    const item = out[k];
    if (
      item.type !== "character" &&
      item.type !== "parenthetical" &&
      item.type !== "dialogue"
    ) {
      break;
    }
    item.dualDialogueGroup = groupSeq;
    item.dualDialogueSide = "left";
    if (item.type === "character") {
      break;
    }
  }
}

export function parseFountainToElements(
  rawText: string
): ParsedElementDraft[] {
  const text = rawText.replace(/\r\n/g, "\n");
  const lines = text.split("\n");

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
  let activeRightDualGroup: number | undefined;
  let nextDualGroupSeq = 1;

  for (let i = startIdx; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      inDialogue = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (trimmed.startsWith("[[") && trimmed.endsWith("]]")) {
      out.push({
        type: "director_note",
        content: trimmed.slice(2, -2).trim(),
      });
      inDialogue = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (trimmed.startsWith(".") && !trimmed.startsWith("..")) {
      const inner = trimmed.slice(1).trim();
      const type: ScriptElementType =
        ALL_SLUG_PREFIX_RE.test(inner) ||
        inner.includes(" - ") ||
        /^(NỘI|NGOẠI)/i.test(inner)
          ? "scene_heading"
          : "shot";
      out.push({ type, content: inner });
      inDialogue = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (trimmed.startsWith("@")) {
      const rawChar = trimmed.slice(1).trim();
      const isDualRight = rawChar.endsWith("^");
      const content = isDualRight ? rawChar.slice(0, -1).trim() : rawChar;
      if (isDualRight) {
        const groupSeq = nextDualGroupSeq;
        nextDualGroupSeq += 1;
        tagPreviousDialogueLeft(out, groupSeq);
        activeRightDualGroup = groupSeq;
        out.push({
          type: "character",
          content,
          dualDialogueGroup: groupSeq,
          dualDialogueSide: "right",
        });
      } else {
        activeRightDualGroup = undefined;
        out.push({ type: "character", content });
      }
      inDialogue = true;
      continue;
    }

    if (trimmed.startsWith(">") && !trimmed.endsWith("<")) {
      out.push({ type: "transition", content: trimmed.slice(1).trim() });
      inDialogue = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (ALL_SLUG_PREFIX_RE.test(trimmed)) {
      out.push({ type: "scene_heading", content: trimmed });
      inDialogue = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (TRANSITION_RE.test(trimmed.toUpperCase())) {
      out.push({ type: "transition", content: trimmed });
      inDialogue = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (inDialogue) {
      const type: ScriptElementType =
        trimmed.startsWith("(") && trimmed.endsWith(")")
          ? "parenthetical"
          : "dialogue";
      out.push({
        type,
        content: trimmed,
        ...(activeRightDualGroup
          ? {
              dualDialogueGroup: activeRightDualGroup,
              dualDialogueSide: "right" as const,
            }
          : {}),
      });
      continue;
    }

    const nextLine = lines[i + 1]?.trim();
    const cleanedCandidate = trimmed.replace(/\s*\^\s*$/, "").trim();
    const lettersOnly = cleanedCandidate.replace(/[^A-Za-zÀ-ỹ]/g, "");
    if (
      nextLine &&
      lettersOnly.length > 0 &&
      cleanedCandidate === cleanedCandidate.toUpperCase() &&
      cleanedCandidate.length <= 48 &&
      !/[.!?]$/.test(cleanedCandidate)
    ) {
      const isDualRight = trimmed.endsWith("^");
      if (isDualRight) {
        const groupSeq = nextDualGroupSeq;
        nextDualGroupSeq += 1;
        tagPreviousDialogueLeft(out, groupSeq);
        activeRightDualGroup = groupSeq;
        out.push({
          type: "character",
          content: cleanedCandidate,
          dualDialogueGroup: groupSeq,
          dualDialogueSide: "right",
        });
      } else {
        activeRightDualGroup = undefined;
        out.push({ type: "character", content: cleanedCandidate });
      }
      inDialogue = true;
      continue;
    }

    activeRightDualGroup = undefined;
    out.push({ type: "action", content: trimmed });
  }

  return out;
}
