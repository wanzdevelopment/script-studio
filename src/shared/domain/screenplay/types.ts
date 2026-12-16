import type {
  DualDialogueSide,
  FontFamily,
  HeadingStyleRule,
  PageMargins,
  PaperSize,
  RevisionColor,
  SceneNumberingRule,
  ScriptElementType,
  ScriptFormat,
  VietnameseFormatConfig,
} from "../enums";

export interface ClientScriptElement {
  id: string;
  type: ScriptElementType;
  content: string;
  sortOrder: number;
  sceneId: string | null;
  formattingAttrs?: Record<string, unknown>;
  dualDialogueGroupId?: string | null;
  dualDialogueSide?: DualDialogueSide | null;
  revisionColor?: RevisionColor;
  revisionMarked?: boolean;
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
  linkedBeats: Array<{ id: string; title: string }>;
  linkedEvents: Array<{ id: string; title: string; storyDateLabel: string }>;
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

export interface PaginatedSingleBlock {
  kind: "single";
  element: ClientScriptElement;
  linesCount: number;
  spaceBeforeLines: number;
  sceneNumberDisplay?: string;
  /** When a long dialogue is split across pages, this slice holds the rendered text for this page. */
  sliceText?: string;
  isSplitStart?: boolean;
  isSplitContinuation?: boolean;
  moreMarker?: string;
  continuedCharacterCue?: string;
}

export interface PaginatedDualColumnItem {
  element: ClientScriptElement;
  linesCount: number;
  spaceBeforeLines: number;
}

export interface PaginatedDualDialogueBlock {
  kind: "dual_dialogue";
  groupId: string;
  spaceBeforeLines: number;
  linesCount: number;
  left: PaginatedDualColumnItem[];
  right: PaginatedDualColumnItem[];
}

export type PaginatedBlock = PaginatedSingleBlock | PaginatedDualDialogueBlock;

export interface ScreenplayPage {
  pageNumber: number;
  blocks: PaginatedBlock[];
}

export interface PaginationResult {
  pages: ScreenplayPage[];
  pageCount: number;
  wordCount: number;
  sceneCount: number;
  estimatedRuntimeMin: number;
  linesPerPage: number;
  printableWidthIn: number;
  printableHeightIn: number;
}

export interface ScreenplayVersionSummary {
  id: string;
  versionNumber: number;
  label: string;
  revisionColor: RevisionColor;
  notes: string;
  isCurrent: boolean;
  createdAt: string;
}
