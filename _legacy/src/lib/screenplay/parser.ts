import type { ScriptElementType } from "@/lib/domain/enums";

export interface ParsedElementDraft {
  type: ScriptElementType;
  content: string;
}

const SLUGLINE_RE =
  /^(INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.?|INT\.|EXT\.|NỘI\/NGOẠI\.?|NGOẠI\/NỘI\.?|NỘI\.|NGOẠI\.|NỘI\s+-|NGOẠI\s+-)\s+.+/i;

const TRANSITION_RE =
  /^(?:[A-ZÀ-Ỹ0-9\s]+TO:|FADE IN:|FADE OUT\.|FADE TO BLACK\.|CUT TO BLACK\.|CẮT SANG:|CHUYỂN CẢNH:|HẾT CẢNH\.?)$/;

function isLikelyCharacterLine(line: string, nextLine?: string): boolean {
  if (!nextLine || !nextLine.trim()) return false;
  const trimmed = line.trim();
  if (trimmed.length < 1 || trimmed.length > 48) return false;
  if (SLUGLINE_RE.test(trimmed) || TRANSITION_RE.test(trimmed)) return false;
  if (trimmed.endsWith(".") || trimmed.endsWith("!") || trimmed.endsWith("?")) {
    return false;
  }
  const lettersOnly = trimmed.replace(/[^A-Za-zÀ-ỹ]/g, "");
  if (!lettersOnly) return false;
  return trimmed === trimmed.toUpperCase();
}

export function parsePastedTextToElements(
  rawText: string
): ParsedElementDraft[] {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const result: ParsedElementDraft[] = [];
  let inDialogueBlock = false;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      inDialogueBlock = false;
      continue;
    }

    // Fountain forced markers
    if (trimmed.startsWith(".") && trimmed.length > 1 && !trimmed.startsWith("..")) {
      result.push({ type: "scene_heading", content: trimmed.slice(1).trim() });
      inDialogueBlock = false;
      continue;
    }
    if (trimmed.startsWith("@") && trimmed.length > 1) {
      result.push({ type: "character", content: trimmed.slice(1).trim() });
      inDialogueBlock = true;
      continue;
    }
    if (trimmed.startsWith(">") && trimmed.length > 1) {
      result.push({ type: "transition", content: trimmed.slice(1).trim() });
      inDialogueBlock = false;
      continue;
    }

    if (SLUGLINE_RE.test(trimmed)) {
      result.push({ type: "scene_heading", content: trimmed });
      inDialogueBlock = false;
      continue;
    }

    if (TRANSITION_RE.test(trimmed)) {
      result.push({ type: "transition", content: trimmed });
      inDialogueBlock = false;
      continue;
    }

    if (inDialogueBlock) {
      if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
        result.push({ type: "parenthetical", content: trimmed });
      } else {
        result.push({ type: "dialogue", content: trimmed });
      }
      continue;
    }

    if (isLikelyCharacterLine(trimmed, lines[i + 1])) {
      result.push({ type: "character", content: trimmed });
      inDialogueBlock = true;
      continue;
    }

    result.push({ type: "action", content: trimmed });
  }

  return result;
}
