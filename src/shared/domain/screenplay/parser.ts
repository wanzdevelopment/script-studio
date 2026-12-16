import type { DualDialogueSide, ScriptElementType } from "../enums";

export interface ParsedElementDraft {
  type: ScriptElementType;
  content: string;
  dualDialogueGroup?: number;
  dualDialogueSide?: DualDialogueSide;
}

const SLUGLINE_RE =
  /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.|EXT\.|NỘI\.?\/NGOẠI\.?|NGOẠI\.?\/NỘI\.?|NỘI\.|NGOẠI\.|NỘI\s+-|NGOẠI\s+-)\s+.+/i;

const TRANSITION_RE =
  /^(?:[A-ZÀ-Ỹ0-9\s]+TO:|FADE IN:|FADE OUT\.|FADE TO BLACK\.|CUT TO BLACK\.|CẮT SANG:|CHUYỂN CẢNH:|HẾT CẢNH\.?)$/;

function isLikelyCharacterLine(line: string, nextLine?: string): boolean {
  if (!nextLine || !nextLine.trim()) return false;
  const trimmed = line.trim().replace(/\s*\^\s*$/, "").trim();
  if (trimmed.length < 1 || trimmed.length > 48) return false;
  if (SLUGLINE_RE.test(trimmed) || TRANSITION_RE.test(trimmed)) return false;
  if (trimmed.endsWith(".") || trimmed.endsWith("!") || trimmed.endsWith("?")) {
    return false;
  }
  const lettersOnly = trimmed.replace(/[^A-Za-zÀ-ỹ]/g, "");
  if (!lettersOnly) return false;
  return trimmed === trimmed.toUpperCase();
}

function attachDualDialogueGroup(
  result: ParsedElementDraft[],
  groupSeq: number
): void {
  // Walk backward to find the previous character block and tag it as "left"
  for (let k = result.length - 1; k >= 0; k -= 1) {
    const item = result[k];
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

export function parsePastedTextToElements(
  rawText: string
): ParsedElementDraft[] {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const result: ParsedElementDraft[] = [];
  let inDialogueBlock = false;
  let activeRightDualGroup: number | undefined;
  let nextDualGroupSeq = 1;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      inDialogueBlock = false;
      activeRightDualGroup = undefined;
      continue;
    }

    // Fountain forced markers
    if (trimmed.startsWith(".") && trimmed.length > 1 && !trimmed.startsWith("..")) {
      result.push({ type: "scene_heading", content: trimmed.slice(1).trim() });
      inDialogueBlock = false;
      activeRightDualGroup = undefined;
      continue;
    }
    if (trimmed.startsWith("@") && trimmed.length > 1) {
      const charText = trimmed.slice(1).trim();
      const isDualRight = charText.endsWith("^");
      const cleanedChar = isDualRight
        ? charText.slice(0, -1).trim()
        : charText;
      if (isDualRight) {
        const groupSeq = nextDualGroupSeq;
        nextDualGroupSeq += 1;
        attachDualDialogueGroup(result, groupSeq);
        activeRightDualGroup = groupSeq;
        result.push({
          type: "character",
          content: cleanedChar,
          dualDialogueGroup: groupSeq,
          dualDialogueSide: "right",
        });
      } else {
        activeRightDualGroup = undefined;
        result.push({ type: "character", content: cleanedChar });
      }
      inDialogueBlock = true;
      continue;
    }
    if (trimmed.startsWith(">") && trimmed.length > 1) {
      result.push({ type: "transition", content: trimmed.slice(1).trim() });
      inDialogueBlock = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (SLUGLINE_RE.test(trimmed)) {
      result.push({ type: "scene_heading", content: trimmed });
      inDialogueBlock = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (TRANSITION_RE.test(trimmed)) {
      result.push({ type: "transition", content: trimmed });
      inDialogueBlock = false;
      activeRightDualGroup = undefined;
      continue;
    }

    if (inDialogueBlock) {
      const type: ScriptElementType =
        trimmed.startsWith("(") && trimmed.endsWith(")")
          ? "parenthetical"
          : "dialogue";
      result.push({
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

    if (isLikelyCharacterLine(trimmed, lines[i + 1])) {
      const isDualRight = trimmed.endsWith("^");
      const cleanedChar = isDualRight
        ? trimmed.slice(0, -1).trim()
        : trimmed;
      if (isDualRight) {
        const groupSeq = nextDualGroupSeq;
        nextDualGroupSeq += 1;
        attachDualDialogueGroup(result, groupSeq);
        activeRightDualGroup = groupSeq;
        result.push({
          type: "character",
          content: cleanedChar,
          dualDialogueGroup: groupSeq,
          dualDialogueSide: "right",
        });
      } else {
        activeRightDualGroup = undefined;
        result.push({ type: "character", content: cleanedChar });
      }
      inDialogueBlock = true;
      continue;
    }

    activeRightDualGroup = undefined;
    result.push({ type: "action", content: trimmed });
  }

  return result;
}
