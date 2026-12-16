import type {
  FontFamily,
  RevisionColor,
  ScriptElementType,
} from "../enums";
import type { ScreenplaySettingsResolved } from "./types";

export const FONT_FAMILY_LABELS: Record<FontFamily, string> = {
  courier_prime: "Courier Prime",
  courier_new: "Courier New (VN)",
  ibm_plex_mono: "IBM Plex Mono (VN)",
  inter: "Inter (Sans)",
  times_new_roman: "Times New Roman / Noto Serif",
};

export const REVISION_COLOR_STYLES: Record<
  RevisionColor,
  { hex: string; borderHex: string; badgeBgHex: string; badgeTextHex: string }
> = {
  white: {
    hex: "#ffffff",
    borderHex: "#d4d4d8",
    badgeBgHex: "#f4f4f5",
    badgeTextHex: "#27272a",
  },
  blue: {
    hex: "#eff6ff",
    borderHex: "#3b82f6",
    badgeBgHex: "#dbeafe",
    badgeTextHex: "#1d4ed8",
  },
  pink: {
    hex: "#fdf2f8",
    borderHex: "#ec4899",
    badgeBgHex: "#fce7f3",
    badgeTextHex: "#be185d",
  },
  yellow: {
    hex: "#fefce8",
    borderHex: "#eab308",
    badgeBgHex: "#fef9c3",
    badgeTextHex: "#a16207",
  },
  green: {
    hex: "#f0fdf4",
    borderHex: "#22c55e",
    badgeBgHex: "#dcfce7",
    badgeTextHex: "#15803d",
  },
  goldenrod: {
    hex: "#fffbeb",
    borderHex: "#d97706",
    badgeBgHex: "#fde68a",
    badgeTextHex: "#92400e",
  },
};

export function hasExtendedDiacritics(text: string): boolean {
  return /[\u00C0-\u024F\u1E00-\u1EFF]/.test(text);
}

/**
 * Resolve CSS font-family stack using bundled offline @font-face fonts in globals.css.
 * Courier Prime covers standard Latin; when Vietnamese diacritics are present or a
 * Vietnamese-safe stack is requested, prefer IBM Plex Mono / Courier New so diacritics render crisply.
 */
export function getScreenplayFontStack(
  fontFamily: FontFamily,
  opts?: { preferVietnameseSafe?: boolean; text?: string }
): string {
  switch (fontFamily) {
    case "inter":
      return '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    case "times_new_roman":
      return '"Noto Serif", "Times New Roman", Times, serif';
    case "ibm_plex_mono":
      return '"IBM Plex Mono", "Courier Prime", "Courier New", Courier, monospace';
    case "courier_new":
      return '"Courier New", "IBM Plex Mono", "Courier Prime", Courier, monospace';
    case "courier_prime":
    default: {
      const needsVn =
        Boolean(opts?.preferVietnameseSafe) ||
        Boolean(opts?.text && hasExtendedDiacritics(opts.text));
      if (needsVn) {
        return '"IBM Plex Mono", "Courier New", "Courier Prime", Courier, monospace';
      }
      return '"Courier Prime", "IBM Plex Mono", "Courier New", Courier, monospace';
    }
  }
}

export const SCREENPLAY_LINE_SCALE = 1.18;

export function getEffectiveLineHeight(
  settings: ScreenplaySettingsResolved
): number {
  return Math.max(0.9, settings.lineHeight) * SCREENPLAY_LINE_SCALE;
}

export function getLineHeightPt(settings: ScreenplaySettingsResolved): number {
  return settings.fontSizePt * getEffectiveLineHeight(settings);
}

export function getLineHeightPx(settings: ScreenplaySettingsResolved): number {
  return (getLineHeightPt(settings) * 96) / 72;
}

export function buildSceneHeading(
  intExt: string,
  location: string,
  timeOfDay: string
): string {
  const prefix = intExt.trim();
  const loc = location.trim();
  const tod = timeOfDay.trim();
  const head = [prefix, loc].filter(Boolean).join(" ");
  if (head && tod) return `${head} - ${tod}`;
  if (head) return head;
  return tod;
}

export interface ParsedSceneHeading {
  intExt: string;
  location: string;
  timeOfDay: string;
}

const SLUGLINE_PREFIX_RE =
  /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.|EXT\.|NỘI\.?\/NGOẠI\.?|NGOẠI\.?\/NỘI\.?|NỘI\.|NGOẠI\.|NỘI\s+-|NGOẠI\s+-)\s*(.*)$/i;

export function parseSceneHeading(raw: string): ParsedSceneHeading {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { intExt: "", location: "", timeOfDay: "" };
  }

  let intExt = "";
  let rest = trimmed;

  const prefixMatch = trimmed.match(SLUGLINE_PREFIX_RE);
  if (prefixMatch) {
    intExt = prefixMatch[1].replace(/[-\s]+$/, "").toUpperCase();
    rest = (prefixMatch[2] || "").trim();
  }

  const parts = rest.split(/\s+[-–]\s+/);
  if (parts.length >= 2) {
    const timeOfDay = parts[parts.length - 1]?.trim() || "";
    const location = parts.slice(0, -1).join(" - ").trim();
    return { intExt, location, timeOfDay };
  }

  return { intExt, location: rest, timeOfDay: "" };
}

const AUTO_SCENE_HEADING_START_RE =
  /^(INT\.?\/EXT\.?|EXT\.?\/INT\.?|I\/E\.?|INT\.|EXT\.|NỘI\.?\/NGOẠI\.?|NGOẠI\.?\/NỘI\.?|NỘI\.|NGOẠI\.|NỘI\s+-|NGOẠI\s+-)\s+/i;

const AUTO_TRANSITION_RE =
  /^(?:[A-ZÀ-Ỹ0-9\s]+TO:|FADE IN:|FADE OUT\.|FADE TO BLACK\.|CUT TO BLACK\.|CẮT SANG:|CHUYỂN CẢNH:|HẾT CẢNH\.?)$/;

export function detectElementTypeFromText(
  currentType: ScriptElementType,
  text: string
): ScriptElementType | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (currentType === "action" || currentType === "general") {
    if (AUTO_SCENE_HEADING_START_RE.test(text)) {
      return "scene_heading";
    }
    if (trimmed.length >= 5 && AUTO_TRANSITION_RE.test(trimmed.toUpperCase())) {
      return "transition";
    }
  }

  if (currentType === "dialogue" && text.startsWith("(") && text.length <= 2) {
    return "parenthetical";
  }

  return null;
}

export function getNextElementOnEnter(
  currentType: ScriptElementType,
  isEmpty: boolean
): ScriptElementType {
  if (
    isEmpty &&
    (currentType === "dialogue" ||
      currentType === "parenthetical" ||
      currentType === "character")
  ) {
    return "action";
  }
  switch (currentType) {
    case "scene_heading":
      return "action";
    case "character":
      return "dialogue";
    case "parenthetical":
      return "dialogue";
    case "dialogue":
      return "action";
    case "transition":
      return "scene_heading";
    default:
      return "action";
  }
}

const TAB_CYCLE: ScriptElementType[] = [
  "action",
  "character",
  "parenthetical",
  "dialogue",
  "transition",
  "scene_heading",
  "shot",
  "director_note",
  "general",
];

export function getNextElementOnTab(
  currentType: ScriptElementType,
  shiftKey: boolean,
  prevType?: ScriptElementType,
  isCurrentEmpty?: boolean
): ScriptElementType {
  if (
    !shiftKey &&
    prevType === "character" &&
    currentType === "dialogue" &&
    isCurrentEmpty
  ) {
    return "parenthetical";
  }
  const idx = TAB_CYCLE.indexOf(currentType);
  if (idx === -1) return "action";
  const step = shiftKey ? -1 : 1;
  const nextIdx = (idx + step + TAB_CYCLE.length) % TAB_CYCLE.length;
  return TAB_CYCLE[nextIdx];
}

export interface ElementGeometry {
  marginLeftIn: number;
  marginRightIn: number;
  textAlign: "left" | "right" | "center";
  uppercase: boolean;
  bold: boolean;
  italic: boolean;
  spaceBeforeLines: number;
}

export function getElementGeometry(
  type: ScriptElementType,
  settings: ScreenplaySettingsResolved
): ElementGeometry {
  const isVi = settings.formatStandard === "vietnamese_custom";
  const headingBold = settings.headingStyleRule === "bold_uppercase";
  const headingUppercase = settings.headingStyleRule !== "title_case";
  const charUpper = isVi
    ? settings.vietnameseConfig.characterCueUppercase
    : true;
  const viDialogueAlign = settings.vietnameseConfig.dialogueAlignment;

  switch (type) {
    case "scene_heading":
      return {
        marginLeftIn: 0,
        marginRightIn: 0,
        textAlign: "left",
        uppercase: headingUppercase,
        bold: headingBold || !isVi,
        italic: false,
        spaceBeforeLines: 2,
      };
    case "action":
      return {
        marginLeftIn: 0,
        marginRightIn: 0,
        textAlign: "left",
        uppercase: false,
        bold: false,
        italic: false,
        spaceBeforeLines: 1,
      };
    case "character":
      return {
        marginLeftIn: isVi && viDialogueAlign === "left" ? 0 : 2.0,
        marginRightIn: 0.5,
        textAlign: "left",
        uppercase: charUpper,
        bold: isVi,
        italic: false,
        spaceBeforeLines: 1,
      };
    case "dialogue":
      if (isVi && viDialogueAlign === "left") {
        return {
          marginLeftIn: 0,
          marginRightIn: 0.5,
          textAlign: "left",
          uppercase: false,
          bold: false,
          italic: false,
          spaceBeforeLines: 0,
        };
      }
      if (isVi && viDialogueAlign === "tabular") {
        return {
          marginLeftIn: 1.5,
          marginRightIn: 0.5,
          textAlign: "left",
          uppercase: false,
          bold: false,
          italic: false,
          spaceBeforeLines: 0,
        };
      }
      return {
        marginLeftIn: 1.0,
        marginRightIn: 1.5,
        textAlign: "left",
        uppercase: false,
        bold: false,
        italic: false,
        spaceBeforeLines: 0,
      };
    case "parenthetical":
      return {
        marginLeftIn: isVi && viDialogueAlign === "left" ? 0.25 : 1.5,
        marginRightIn: 2.0,
        textAlign: "left",
        uppercase: false,
        bold: false,
        italic: false,
        spaceBeforeLines: 0,
      };
    case "transition":
      return {
        marginLeftIn: 3.5,
        marginRightIn: 0,
        textAlign: "right",
        uppercase: true,
        bold: false,
        italic: false,
        spaceBeforeLines: 1,
      };
    case "shot":
      return {
        marginLeftIn: 0,
        marginRightIn: 0,
        textAlign: "left",
        uppercase: true,
        bold: false,
        italic: false,
        spaceBeforeLines: 1,
      };
    case "director_note":
      return {
        marginLeftIn: 0.35,
        marginRightIn: 0.35,
        textAlign: "left",
        uppercase: false,
        bold: false,
        italic: true,
        spaceBeforeLines: 1,
      };
    case "general":
    default:
      return {
        marginLeftIn: 0,
        marginRightIn: 0,
        textAlign: "left",
        uppercase: false,
        bold: false,
        italic: false,
        spaceBeforeLines: 1,
      };
  }
}

export function getDualDialogueColumnGeometry(
  type: ScriptElementType,
  settings: ScreenplaySettingsResolved
): ElementGeometry {
  const isVi = settings.formatStandard === "vietnamese_custom";
  const charUpper = isVi
    ? settings.vietnameseConfig.characterCueUppercase
    : true;

  switch (type) {
    case "character":
      return {
        marginLeftIn: 0.25,
        marginRightIn: 0,
        textAlign: "center",
        uppercase: charUpper,
        bold: isVi,
        italic: false,
        spaceBeforeLines: 0,
      };
    case "parenthetical":
      return {
        marginLeftIn: 0.2,
        marginRightIn: 0.15,
        textAlign: "left",
        uppercase: false,
        bold: false,
        italic: false,
        spaceBeforeLines: 0,
      };
    case "dialogue":
    default:
      return {
        marginLeftIn: 0,
        marginRightIn: 0,
        textAlign: "left",
        uppercase: false,
        bold: false,
        italic: false,
        spaceBeforeLines: 0,
      };
  }
}

export function normalizeCharacterCueName(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\(CONT['’]?D\)\s*$/i, "")
    .replace(/\s*\(TIẾP THEO\)\s*$/i, "")
    .trim();
}

export function formatElementTextForDisplay(
  type: ScriptElementType,
  content: string,
  settings: ScreenplaySettingsResolved
): string {
  const geo = getElementGeometry(type, settings);
  return geo.uppercase ? content.toUpperCase() : content;
}
