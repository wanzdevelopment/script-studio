import { z } from "zod";

export const PROJECT_TYPES = [
  "feature_film",
  "short_film",
  "tv_series",
  "web_series",
  "tv_movie",
  "documentary",
  "other",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const PROJECT_STATUSES = [
  "idea",
  "in_development",
  "drafting",
  "revising",
  "completed",
  "archived",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const SCRIPT_FORMATS = ["international", "vietnamese_custom"] as const;
export type ScriptFormat = (typeof SCRIPT_FORMATS)[number];

export const PAPER_SIZES = ["us_letter", "a4"] as const;
export type PaperSize = (typeof PAPER_SIZES)[number];

export const FONT_FAMILIES = [
  "courier_prime",
  "courier_new",
  "ibm_plex_mono",
  "inter",
  "times_new_roman",
] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export const STRUCTURE_TYPES = [
  "three_act",
  "five_act",
  "heros_journey",
  "save_the_cat",
  "freytag",
  "non_linear",
  "episodic",
  "short_form",
  "custom",
] as const;
export type StructureType = (typeof STRUCTURE_TYPES)[number];

export const DOCUMENT_TYPES = [
  "story_bible",
  "character_profiles",
  "synopsis",
  "treatment",
  "outline",
  "beat_sheet",
  "scene_list",
  "research",
  "production_notes",
  "reference_images",
  "custom",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const SCENE_NUMBERING_RULES = [
  "auto_numeric",
  "manual",
  "none",
] as const;
export type SceneNumberingRule = (typeof SCENE_NUMBERING_RULES)[number];

export const HEADING_STYLE_RULES = [
  "uppercase",
  "title_case",
  "bold_uppercase",
] as const;
export type HeadingStyleRule = (typeof HEADING_STYLE_RULES)[number];

export const UI_LOCALES = ["vi", "en"] as const;
export type UiLocale = (typeof UI_LOCALES)[number];

export const UI_THEMES = ["light", "dark"] as const;
export type UiTheme = (typeof UI_THEMES)[number];

export const MarginsSchema = z.object({
  topIn: z.number().min(0.25).max(3).default(1),
  bottomIn: z.number().min(0.25).max(3).default(1),
  leftIn: z.number().min(0.5).max(3).default(1.5),
  rightIn: z.number().min(0.25).max(3).default(1),
});
export type PageMargins = z.infer<typeof MarginsSchema>;

export const VietnameseFormatConfigSchema = z.object({
  sceneHeadingPrefixStyle: z
    .enum(["noi_ngoai_vi", "int_ext", "custom"])
    .default("noi_ngoai_vi"),
  dialogueAlignment: z.enum(["indented", "left", "tabular"]).default("indented"),
  characterCueUppercase: z.boolean().default(true),
  showDirectorNotesElement: z.boolean().default(true),
  customProductionNote: z.string().max(300).default(""),
});
export type VietnameseFormatConfig = z.infer<typeof VietnameseFormatConfigSchema>;

export function buildDefaultProjectSettings(scriptFormat: ScriptFormat) {
  if (scriptFormat === "vietnamese_custom") {
    return {
      paperSize: "a4",
      fontFamily: "courier_new",
      fontSizePt: 12,
      lineHeight: 1.15,
      marginsJson: JSON.stringify({
        topIn: 1.0,
        bottomIn: 1.0,
        leftIn: 1.25,
        rightIn: 0.9,
      }),
      sceneNumberingRule: "auto_numeric",
      headingStyleRule: "bold_uppercase",
      vietnameseFormatConfigJson: JSON.stringify(
        VietnameseFormatConfigSchema.parse({})
      ),
      minutesPerPageEstimate: 1.0,
      customElementsJson: JSON.stringify([
        { key: "vi_director_note", label: "Ghi chú đạo diễn" },
      ]),
    };
  }

  return {
    paperSize: "us_letter",
    fontFamily: "courier_prime",
    fontSizePt: 12,
    lineHeight: 1.0,
    marginsJson: JSON.stringify(MarginsSchema.parse({})),
    sceneNumberingRule: "auto_numeric",
    headingStyleRule: "uppercase",
    vietnameseFormatConfigJson: JSON.stringify(
      VietnameseFormatConfigSchema.parse({})
    ),
    minutesPerPageEstimate: 1.0,
    customElementsJson: "[]",
  };
}

export function isEpisodicProjectType(projectType: string): boolean {
  return projectType === "tv_series" || projectType === "web_series";
}

export function defaultStructureForProjectType(
  projectType: string
): StructureType {
  if (isEpisodicProjectType(projectType)) return "episodic";
  if (projectType === "short_film") return "short_form";
  return "three_act";
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const SCRIPT_ELEMENT_TYPES = [
  "scene_heading",
  "action",
  "character",
  "dialogue",
  "parenthetical",
  "transition",
  "shot",
  "general",
  "director_note",
  "custom",
] as const;
export type ScriptElementType = (typeof SCRIPT_ELEMENT_TYPES)[number];

export const REVISION_COLORS = [
  "white",
  "blue",
  "pink",
  "yellow",
  "green",
  "goldenrod",
] as const;
export type RevisionColor = (typeof REVISION_COLORS)[number];

export const DUAL_DIALOGUE_SIDES = ["left", "right"] as const;
export type DualDialogueSide = (typeof DUAL_DIALOGUE_SIDES)[number];

export const SCREENPLAY_VERSION_LABELS = [
  "Draft 1",
  "Draft 2",
  "Revised Draft",
  "Shooting Draft",
  "Final Draft",
] as const;
export type ScreenplayVersionLabel =
  (typeof SCREENPLAY_VERSION_LABELS)[number];

export const EditorShortcutsSchema = z.object({
  save: z.string().min(1).max(40).default("Mod+s"),
  find: z.string().min(1).max(40).default("Mod+f"),
  replace: z.string().min(1).max(40).default("Mod+h"),
  focusMode: z.string().min(1).max(40).default("Mod+Shift+f"),
  undo: z.string().min(1).max(40).default("Mod+z"),
  redo: z.string().min(1).max(40).default("Mod+Shift+z"),
});
export type EditorShortcuts = z.infer<typeof EditorShortcutsSchema>;

export const DEFAULT_SHORTCUTS: EditorShortcuts = EditorShortcutsSchema.parse({});

