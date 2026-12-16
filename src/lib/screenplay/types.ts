import type {
  FontFamily,
  HeadingStyleRule,
  PageMargins,
  PaperSize,
  SceneNumberingRule,
  ScriptElementType,
  ScriptFormat,
  VietnameseFormatConfig,
} from "@/lib/domain/enums";

export interface ClientScriptElement {
  id: string;
  type: ScriptElementType;
  content: string;
  sortOrder: number;
  sceneId: string | null;
  formattingAttrs?: Record<string, unknown>;
}

export interface ClientScene {
  id: string;
  sceneNumber: string;
  heading: string;
  intExt: string;
  location: string;
  timeOfDay: string;
  synopsis: string;
  notes: string;
  actLabel: string;
  sortOrder: number;
  characters: string[];
  characterIds: string[];
  beatCount: number;
  timelineCount: number;
  linkedBeats?: Array<{ id: string; title: string }>;
  linkedEvents?: Array<{ id: string; title: string; storyDateLabel: string }>;
}

export interface ScreenplaySettingsResolved {
  formatStandard: ScriptFormat;
  paperSize: PaperSize;
  fontFamily: FontFamily;
  fontSizePt: number;
  lineHeight: number;
  margins: PageMargins;
  sceneNumberingRule: SceneNumberingRule;
  headingStyleRule: HeadingStyleRule;
  minutesPerPageEstimate: number;
  vietnameseConfig: VietnameseFormatConfig;
}

export interface PaginatedElement {
  element: ClientScriptElement;
  linesCount: number;
  spaceBeforeLines: number;
  sceneNumberDisplay?: string;
}

export interface ScreenplayPage {
  pageNumber: number;
  elements: PaginatedElement[];
}

export interface PaginationResult {
  pages: ScreenplayPage[];
  pageCount: number;
  wordCount: number;
  sceneCount: number;
  estimatedRuntimeMin: number;
}
