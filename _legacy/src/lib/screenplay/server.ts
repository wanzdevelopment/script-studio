import { prisma } from "@/lib/db";
import {
  buildDefaultProjectSettings,
  FONT_FAMILIES,
  HEADING_STYLE_RULES,
  MarginsSchema,
  PAPER_SIZES,
  safeJsonParse,
  SCENE_NUMBERING_RULES,
  SCRIPT_ELEMENT_TYPES,
  VietnameseFormatConfigSchema,
  type FontFamily,
  type HeadingStyleRule,
  type PaperSize,
  type SceneNumberingRule,
  type ScriptElementType,
  type ScriptFormat,
} from "@/lib/domain/enums";
import type {
  ClientScene,
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "./types";

export function resolveScreenplaySettings(
  formatStandard: string,
  settingsRow?: {
    paperSize: string;
    fontFamily: string;
    fontSizePt: number;
    lineHeight: number;
    marginsJson: string;
    sceneNumberingRule: string;
    headingStyleRule: string;
    vietnameseFormatConfigJson: string;
    minutesPerPageEstimate: number;
  } | null
): ScreenplaySettingsResolved {
  const format: ScriptFormat =
    formatStandard === "vietnamese_custom"
      ? "vietnamese_custom"
      : "international";
  const fallback = buildDefaultProjectSettings(format);

  const rawPaper = settingsRow?.paperSize ?? fallback.paperSize;
  const paperSize: PaperSize = (PAPER_SIZES as readonly string[]).includes(
    rawPaper
  )
    ? (rawPaper as PaperSize)
    : "us_letter";

  const rawFont = settingsRow?.fontFamily ?? fallback.fontFamily;
  const fontFamily: FontFamily = (FONT_FAMILIES as readonly string[]).includes(
    rawFont
  )
    ? (rawFont as FontFamily)
    : "courier_prime";

  const rawNumRule =
    settingsRow?.sceneNumberingRule ?? fallback.sceneNumberingRule;
  const sceneNumberingRule: SceneNumberingRule = (
    SCENE_NUMBERING_RULES as readonly string[]
  ).includes(rawNumRule)
    ? (rawNumRule as SceneNumberingRule)
    : "auto_numeric";

  const rawHeadingRule =
    settingsRow?.headingStyleRule ?? fallback.headingStyleRule;
  const headingStyleRule: HeadingStyleRule = (
    HEADING_STYLE_RULES as readonly string[]
  ).includes(rawHeadingRule)
    ? (rawHeadingRule as HeadingStyleRule)
    : "uppercase";

  const margins = MarginsSchema.parse(
    safeJsonParse(settingsRow?.marginsJson ?? fallback.marginsJson, {})
  );
  const vietnameseConfig = VietnameseFormatConfigSchema.parse(
    safeJsonParse(
      settingsRow?.vietnameseFormatConfigJson ??
        fallback.vietnameseFormatConfigJson,
      {}
    )
  );

  return {
    formatStandard: format,
    paperSize,
    fontFamily,
    fontSizePt: settingsRow?.fontSizePt ?? fallback.fontSizePt,
    lineHeight: settingsRow?.lineHeight ?? fallback.lineHeight,
    margins,
    sceneNumberingRule,
    headingStyleRule,
    minutesPerPageEstimate:
      settingsRow?.minutesPerPageEstimate ?? fallback.minutesPerPageEstimate,
    vietnameseConfig,
  };
}

export function normalizeElementType(raw: string): ScriptElementType {
  if ((SCRIPT_ELEMENT_TYPES as readonly string[]).includes(raw)) {
    return raw as ScriptElementType;
  }
  return "action";
}

export async function loadScreenplayWorkspacePayload(
  screenplayId: string,
  workspaceId: string
) {
  const screenplay = await prisma.screenplay.findFirst({
    where: {
      id: screenplayId,
      deletedAt: null,
      project: { workspaceId, deletedAt: null },
    },
    include: {
      project: {
        include: {
          settings: true,
          characters: {
            where: { deletedAt: null },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
          },
          projectChars: {
            where: { character: { deletedAt: null } },
            include: { character: { select: { id: true, name: true } } },
          },
        },
      },
      scenes: {
        where: { deletedAt: null },
        orderBy: { sortOrder: "asc" },
        include: {
          characters: {
            include: { character: { select: { id: true, name: true } } },
          },
          beats: {
            select: { id: true, title: true },
            orderBy: { sortOrder: "asc" },
          },
          timelineEvents: {
            select: { id: true, title: true, storyDateLabel: true },
            orderBy: { chronologyOrder: "asc" },
          },
          _count: {
            select: { beats: true, timelineEvents: true },
          },
        },
      },
      elements: {
        orderBy: { sortOrder: "asc" },
      },
      versions: {
        orderBy: { versionNumber: "desc" },
        select: {
          id: true,
          versionNumber: true,
          label: true,
          notes: true,
          isCurrent: true,
          createdAt: true,
        },
      },
    },
  });

  if (!screenplay) return null;

  const elements: ClientScriptElement[] = screenplay.elements.map((el) => ({
    id: el.id,
    type: normalizeElementType(el.type),
    content: el.content,
    sortOrder: el.sortOrder,
    sceneId: el.sceneId,
    formattingAttrs: safeJsonParse<Record<string, unknown>>(
      el.formattingAttrsJson,
      {}
    ),
  }));

  // Compute spoken character names per scene from elements + linked DB characters
  const cuesByScene = new Map<string, Set<string>>();
  for (const el of elements) {
    if (el.type === "character" && el.sceneId && el.content.trim()) {
      const normalized = el.content
        .trim()
        .replace(/\s*\([^)]*\)\s*$/, "")
        .toUpperCase();
      if (normalized) {
        if (!cuesByScene.has(el.sceneId)) {
          cuesByScene.set(el.sceneId, new Set());
        }
        cuesByScene.get(el.sceneId)!.add(normalized);
      }
    }
  }

  const scenes: ClientScene[] = screenplay.scenes.map((sc) => {
    const dbNames = sc.characters.map((c) => c.character.name);
    const cueNames = Array.from(cuesByScene.get(sc.id) ?? []);
    const mergedNames = Array.from(new Set([...dbNames, ...cueNames]));
    return {
      id: sc.id,
      sceneNumber: sc.sceneNumber,
      heading: sc.heading,
      intExt: sc.intExt,
      location: sc.location,
      timeOfDay: sc.timeOfDay,
      synopsis: sc.synopsis,
      notes: sc.notes,
      actLabel: sc.actLabel,
      sortOrder: sc.sortOrder,
      characters: mergedNames,
      characterIds: sc.characters.map((c) => c.characterId),
      beatCount: sc._count.beats,
      timelineCount: sc._count.timelineEvents,
      linkedBeats: sc.beats,
      linkedEvents: sc.timelineEvents,
    };
  });

  const charMap = new Map<string, { id: string; name: string }>();
  for (const c of screenplay.project.characters) charMap.set(c.id, c);
  for (const pc of screenplay.project.projectChars) {
    charMap.set(pc.character.id, pc.character);
  }
  const mergedProjectCharacters = Array.from(charMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const resolvedSettings = resolveScreenplaySettings(
    screenplay.formatStandard || screenplay.project.scriptFormat,
    screenplay.project.settings
  );

  return {
    screenplay: {
      id: screenplay.id,
      projectId: screenplay.projectId,
      episodeId: screenplay.episodeId,
      title: screenplay.title,
      formatStandard: screenplay.formatStandard,
      currentVersionId: screenplay.currentVersionId,
      pageCount: screenplay.pageCount,
      wordCount: screenplay.wordCount,
      sceneCount: screenplay.sceneCount,
      estimatedRuntimeMin: screenplay.estimatedRuntimeMin,
      updatedAt: screenplay.updatedAt,
      createdAt: screenplay.createdAt,
    },
    project: {
      id: screenplay.project.id,
      title: screenplay.project.title,
      projectType: screenplay.project.projectType,
      writingLanguage: screenplay.project.writingLanguage,
      scriptFormat: screenplay.project.scriptFormat,
    },
    settings: resolvedSettings,
    scenes,
    elements,
    versions: screenplay.versions,
    projectCharacters: mergedProjectCharacters,
  };
}
