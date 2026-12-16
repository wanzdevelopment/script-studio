import { createId } from "@paralleldrive/cuid2";
import { and, asc, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import type {
  ClearScreenplayRecoveryInput,
  CompareScreenplayResultDto,
  CompareScreenplayVersionsInput,
  CreateScreenplayInput,
  CreateScreenplayVersionInput,
  ListScreenplayVersionsInput,
  ReorderScenesInput,
  RestoreScreenplayVersionInput,
  SaveScreenplayContentInput,
  SaveScreenplayContentResultDto,
  ScreenplayRecoveryDto,
  ScreenplayVersionDetailDto,
  ScreenplayWorkspaceDto,
  UpdateSceneMetaInput,
  WriteScreenplayRecoveryInput,
} from "@shared/contracts/screenplay.contract";
import {
  buildDefaultProjectSettings,
  DUAL_DIALOGUE_SIDES,
  FONT_FAMILIES,
  HEADING_STYLE_RULES,
  MarginsSchema,
  PAPER_SIZES,
  REVISION_COLORS,
  safeJsonParse,
  SCENE_NUMBERING_RULES,
  SCRIPT_ELEMENT_TYPES,
  VietnameseFormatConfigSchema,
  type DualDialogueSide,
  type FontFamily,
  type HeadingStyleRule,
  type PaperSize,
  type RevisionColor,
  type SceneNumberingRule,
  type ScriptElementType,
  type ScriptFormat,
} from "@shared/domain/enums";
import {
  buildSceneHeading,
  compareScreenplaySnapshots,
  normalizeCharacterCueName,
  paginateScreenplay,
  parseSceneHeading,
  type ClientScene,
  type ClientScriptElement,
  type ScreenplaySettingsResolved,
  type SnapshotElement,
} from "@shared/domain/screenplay";
import {
  characters,
  projectCharacters,
  projects,
  projectSettings,
  sceneCharacters,
  scenes,
  screenplays,
  screenplayVersions,
  scriptElements,
  storyBeats,
  timelineEvents,
} from "@main/database/schema";
import { runInTransaction } from "@main/database/transaction";
import {
  clearRecoverySnapshot,
  readRecoverySnapshot,
  writeRecoverySnapshot,
} from "@main/filesystem/recovery-journal";
import { autoSyncSpokenCharactersForScreenplayTx } from "@main/services/character.service";
import type { ActiveVaultContext } from "@main/services/vault.service";

export function normalizeElementType(raw: string): ScriptElementType {
  if ((SCRIPT_ELEMENT_TYPES as readonly string[]).includes(raw)) {
    return raw as ScriptElementType;
  }
  return "action";
}

export function normalizeRevisionColor(raw?: string | null): RevisionColor {
  if (raw && (REVISION_COLORS as readonly string[]).includes(raw)) {
    return raw as RevisionColor;
  }
  return "white";
}

export function normalizeDualSide(
  raw?: string | null
): DualDialogueSide | null {
  if (raw && (DUAL_DIALOGUE_SIDES as readonly string[]).includes(raw)) {
    return raw as DualDialogueSide;
  }
  return null;
}

export function resolveScreenplaySettings(
  formatStandard: string,
  settingsRow?: typeof projectSettings.$inferSelect | null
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

function assertOwnedScreenplay(ctx: ActiveVaultContext, screenplayId: string) {
  const sp = ctx.db
    .select()
    .from(screenplays)
    .where(and(eq(screenplays.id, screenplayId), isNull(screenplays.deletedAt)))
    .get();
  if (!sp) {
    throw new Error("Screenplay not found");
  }

  const proj = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.id, sp.projectId),
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.deletedAt)
      )
    )
    .get();
  if (!proj) {
    throw new Error("Screenplay not found");
  }

  return { sp, proj };
}

function mapElementRow(
  el: typeof scriptElements.$inferSelect
): ClientScriptElement {
  return {
    id: el.id,
    type: normalizeElementType(el.type),
    content: el.content,
    sortOrder: el.sortOrder,
    sceneId: el.sceneId,
    formattingAttrs: safeJsonParse<Record<string, unknown>>(
      el.formattingAttrsJson,
      {}
    ),
    dualDialogueGroupId: el.dualDialogueGroupId ?? null,
    dualDialogueSide: normalizeDualSide(el.dualDialogueSide),
    revisionColor: normalizeRevisionColor(el.revisionColor),
    revisionMarked: Boolean(el.revisionMarked),
  };
}

function seedStarterSceneTx(
  ctx: ActiveVaultContext,
  screenplayId: string,
  formatStandard: string,
  now: string
): SnapshotElement[] {
  const isVi = formatStandard === "vietnamese_custom";
  const initialHeading = isVi
    ? "NỘI. ĐỊA ĐIỂM - NGÀY"
    : "INT. LOCATION - DAY";
  const parsed = parseSceneHeading(initialHeading);
  const sceneId = createId();
  const headingElId = createId();
  const actionElId = createId();

  ctx.db
    .insert(scenes)
    .values({
      id: sceneId,
      screenplayId,
      sceneNumber: "1",
      heading: initialHeading,
      intExt: parsed.intExt,
      location: parsed.location,
      timeOfDay: parsed.timeOfDay,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  ctx.db
    .insert(scriptElements)
    .values([
      {
        id: headingElId,
        screenplayId,
        sceneId,
        type: "scene_heading",
        content: initialHeading,
        sortOrder: 0,
        formattingAttrsJson: "{}",
        revisionColor: "white",
        revisionMarked: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: actionElId,
        screenplayId,
        sceneId,
        type: "action",
        content: "",
        sortOrder: 1,
        formattingAttrsJson: "{}",
        revisionColor: "white",
        revisionMarked: false,
        createdAt: now,
        updatedAt: now,
      },
    ])
    .run();

  return [
    {
      id: headingElId,
      type: "scene_heading",
      content: initialHeading,
      sceneId,
      revisionColor: "white",
      revisionMarked: false,
    },
    {
      id: actionElId,
      type: "action",
      content: "",
      sceneId,
      revisionColor: "white",
      revisionMarked: false,
    },
  ];
}

export function createScreenplay(
  ctx: ActiveVaultContext,
  input: CreateScreenplayInput
): ScreenplayWorkspaceDto {
  const proj = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.id, input.projectId),
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.deletedAt)
      )
    )
    .get();
  if (!proj) {
    throw new Error("Project not found");
  }

  const formatStandard = input.formatStandard ?? proj.scriptFormat;
  const now = new Date().toISOString();

  const screenplayId = createId();
  const versionId = createId();

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .insert(screenplays)
      .values({
        id: screenplayId,
        projectId: proj.id,
        episodeId: input.episodeId ?? null,
        title: input.title.trim(),
        formatStandard,
        currentVersionId: versionId,
        pageCount: 1,
        wordCount: 4,
        sceneCount: 1,
        estimatedRuntimeMin: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const initialSnapshot = seedStarterSceneTx(
      ctx,
      screenplayId,
      formatStandard,
      now
    );

    ctx.db
      .insert(screenplayVersions)
      .values({
        id: versionId,
        screenplayId,
        versionNumber: 1,
        label: "Draft 1",
        revisionColor: "white",
        notes: "",
        isCurrent: true,
        snapshotJson: JSON.stringify(initialSnapshot),
        createdAt: now,
      })
      .run();
  });

  return getScreenplayWorkspace(ctx, screenplayId);
}

export function getScreenplayWorkspace(
  ctx: ActiveVaultContext,
  screenplayId: string
): ScreenplayWorkspaceDto {
  const { sp, proj } = assertOwnedScreenplay(ctx, screenplayId);

  const settingsRow = ctx.db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, proj.id))
    .get();

  const resolvedSettings = resolveScreenplaySettings(
    sp.formatStandard || proj.scriptFormat,
    settingsRow
  );

  let sceneRows = ctx.db
    .select()
    .from(scenes)
    .where(and(eq(scenes.screenplayId, sp.id), isNull(scenes.deletedAt)))
    .orderBy(asc(scenes.sortOrder))
    .all();

  let elementRows = ctx.db
    .select()
    .from(scriptElements)
    .where(eq(scriptElements.screenplayId, sp.id))
    .orderBy(asc(scriptElements.sortOrder))
    .all();

  // Seed an initial starter scene + action line if opened from an unpopulated screenplay (e.g., auto-created on Project creation)
  if (sceneRows.length === 0 && elementRows.length === 0) {
    const seedNow = new Date().toISOString();
    runInTransaction(ctx.sqlite, () => {
      seedStarterSceneTx(
        ctx,
        sp.id,
        sp.formatStandard || proj.scriptFormat,
        seedNow
      );
      ctx.db
        .update(screenplays)
        .set({ sceneCount: 1, pageCount: 1 })
        .where(eq(screenplays.id, sp.id))
        .run();
    });
    sceneRows = ctx.db
      .select()
      .from(scenes)
      .where(and(eq(scenes.screenplayId, sp.id), isNull(scenes.deletedAt)))
      .orderBy(asc(scenes.sortOrder))
      .all();
    elementRows = ctx.db
      .select()
      .from(scriptElements)
      .where(eq(scriptElements.screenplayId, sp.id))
      .orderBy(asc(scriptElements.sortOrder))
      .all();
  }

  const elements: ClientScriptElement[] = elementRows.map(mapElementRow);

  const versionRows = ctx.db
    .select({
      id: screenplayVersions.id,
      versionNumber: screenplayVersions.versionNumber,
      label: screenplayVersions.label,
      revisionColor: screenplayVersions.revisionColor,
      notes: screenplayVersions.notes,
      isCurrent: screenplayVersions.isCurrent,
      createdAt: screenplayVersions.createdAt,
    })
    .from(screenplayVersions)
    .where(eq(screenplayVersions.screenplayId, sp.id))
    .orderBy(desc(screenplayVersions.versionNumber))
    .all();

  const directChars = ctx.db
    .select({ id: characters.id, name: characters.name })
    .from(characters)
    .where(and(eq(characters.projectId, proj.id), isNull(characters.deletedAt)))
    .orderBy(asc(characters.name))
    .all();

  const linkedProjectChars = ctx.db
    .select({ id: characters.id, name: characters.name })
    .from(projectCharacters)
    .innerJoin(characters, eq(projectCharacters.characterId, characters.id))
    .where(
      and(
        eq(projectCharacters.projectId, proj.id),
        isNull(characters.deletedAt)
      )
    )
    .all();

  const charMap = new Map<string, { id: string; name: string }>();
  for (const c of directChars) charMap.set(c.id, c);
  for (const c of linkedProjectChars) charMap.set(c.id, c);
  const mergedProjectCharacters = Array.from(charMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  // Spoken cues per scene
  const cuesByScene = new Map<string, Set<string>>();
  for (const el of elements) {
    if (el.type === "character" && el.sceneId && el.content.trim()) {
      const normalized = normalizeCharacterCueName(el.content).toUpperCase();
      if (normalized) {
        if (!cuesByScene.has(el.sceneId)) {
          cuesByScene.set(el.sceneId, new Set());
        }
        cuesByScene.get(el.sceneId)!.add(normalized);
      }
    }
  }

  const sceneIds = sceneRows.map((s) => s.id);
  const sceneCharByScene = new Map<
    string,
    Array<{ id: string; name: string }>
  >();
  const beatsByScene = new Map<string, Array<{ id: string; title: string }>>();
  const eventsByScene = new Map<
    string,
    Array<{ id: string; title: string; storyDateLabel: string }>
  >();

  if (sceneIds.length > 0) {
    const scCharRows = ctx.db
      .select({
        sceneId: sceneCharacters.sceneId,
        id: characters.id,
        name: characters.name,
      })
      .from(sceneCharacters)
      .innerJoin(characters, eq(sceneCharacters.characterId, characters.id))
      .where(
        and(
          inArray(sceneCharacters.sceneId, sceneIds),
          isNull(characters.deletedAt)
        )
      )
      .all();

    for (const row of scCharRows) {
      if (!sceneCharByScene.has(row.sceneId)) {
        sceneCharByScene.set(row.sceneId, []);
      }
      sceneCharByScene.get(row.sceneId)!.push({ id: row.id, name: row.name });
    }

    const beatRows = ctx.db
      .select({
        sceneId: storyBeats.sceneId,
        id: storyBeats.id,
        title: storyBeats.title,
      })
      .from(storyBeats)
      .where(inArray(storyBeats.sceneId, sceneIds))
      .orderBy(asc(storyBeats.sortOrder))
      .all();

    for (const row of beatRows) {
      if (!row.sceneId) continue;
      if (!beatsByScene.has(row.sceneId)) beatsByScene.set(row.sceneId, []);
      beatsByScene.get(row.sceneId)!.push({ id: row.id, title: row.title });
    }

    const eventRows = ctx.db
      .select({
        sceneId: timelineEvents.sceneId,
        id: timelineEvents.id,
        title: timelineEvents.title,
        storyDateLabel: timelineEvents.storyDateLabel,
      })
      .from(timelineEvents)
      .where(inArray(timelineEvents.sceneId, sceneIds))
      .orderBy(asc(timelineEvents.chronologyOrder))
      .all();

    for (const row of eventRows) {
      if (!row.sceneId) continue;
      if (!eventsByScene.has(row.sceneId)) eventsByScene.set(row.sceneId, []);
      eventsByScene.get(row.sceneId)!.push({
        id: row.id,
        title: row.title,
        storyDateLabel: row.storyDateLabel,
      });
    }
  }

  const mappedScenes: ClientScene[] = sceneRows.map((sc) => {
    const dbChars = sceneCharByScene.get(sc.id) ?? [];
    const cueNames = Array.from(cuesByScene.get(sc.id) ?? []);
    const mergedNames = Array.from(
      new Set([...dbChars.map((c) => c.name), ...cueNames])
    );
    const linkedBeats = beatsByScene.get(sc.id) ?? [];
    const linkedEvents = eventsByScene.get(sc.id) ?? [];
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
      characterIds: dbChars.map((c) => c.id),
      beatCount: linkedBeats.length,
      timelineCount: linkedEvents.length,
      linkedBeats,
      linkedEvents,
    };
  });

  // Check crash recovery snapshot in Vault recovery directory
  let recoverySnapshot: ScreenplayRecoveryDto | null = null;
  const rawRecovery = readRecoverySnapshot(
    ctx.paths.recoveryDir,
    "screenplay",
    sp.id
  );
  if (rawRecovery && Array.isArray(rawRecovery.payload)) {
    recoverySnapshot = {
      screenplayId: sp.id,
      title: rawRecovery.title || sp.title,
      baseUpdatedAt: rawRecovery.baseUpdatedAt,
      savedAt: rawRecovery.savedAt,
      elements: rawRecovery.payload as ClientScriptElement[],
    };
  }

  return {
    screenplay: {
      id: sp.id,
      projectId: sp.projectId,
      episodeId: sp.episodeId,
      title: sp.title,
      formatStandard: sp.formatStandard,
      currentVersionId: sp.currentVersionId,
      pageCount: sp.pageCount,
      wordCount: sp.wordCount,
      sceneCount: sp.sceneCount,
      estimatedRuntimeMin: sp.estimatedRuntimeMin,
      updatedAt: sp.updatedAt,
      createdAt: sp.createdAt,
    },
    project: {
      id: proj.id,
      title: proj.title,
      projectType: proj.projectType,
      writingLanguage: proj.writingLanguage,
      scriptFormat: proj.scriptFormat,
    },
    settings: resolvedSettings,
    scenes: mappedScenes,
    elements,
    versions: versionRows.map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
      label: v.label,
      revisionColor: normalizeRevisionColor(v.revisionColor),
      notes: v.notes,
      isCurrent: Boolean(v.isCurrent),
      createdAt: v.createdAt,
    })),
    projectCharacters: mergedProjectCharacters,
    recoverySnapshot,
  };
}

function syncScenesAndElementsTx(
  ctx: ActiveVaultContext,
  spId: string,
  resolvedSettings: ScreenplaySettingsResolved,
  incomingElements: Array<{
    id: string;
    type: ScriptElementType;
    content: string;
    sceneId?: string | null;
    formattingAttrs?: Record<string, unknown>;
    dualDialogueGroupId?: string | null;
    dualDialogueSide?: DualDialogueSide | null;
    revisionColor?: RevisionColor;
    revisionMarked?: boolean;
  }>,
  options?: { title?: string }
): Record<string, string> {
  const now = new Date().toISOString();

  const existingScenes = ctx.db
    .select()
    .from(scenes)
    .where(eq(scenes.screenplayId, spId))
    .all();

  const existingElements = ctx.db
    .select({ id: scriptElements.id })
    .from(scriptElements)
    .where(eq(scriptElements.screenplayId, spId))
    .all();

  const existingSceneMap = new Map(existingScenes.map((s) => [s.id, s]));
  const ownedElementIds = new Set(existingElements.map((e) => e.id));
  const idRemap: Record<string, string> = {};

  const foreignCandidates = Array.from(
    new Set(
      incomingElements.map((e) => e.id).filter((eid) => !ownedElementIds.has(eid))
    )
  );
  const collidingIds = new Set<string>();
  if (foreignCandidates.length > 0) {
    const clashes = ctx.db
      .select({ id: scriptElements.id })
      .from(scriptElements)
      .where(
        and(
          inArray(scriptElements.id, foreignCandidates),
          ne(scriptElements.screenplayId, spId)
        )
      )
      .all();
    clashes.forEach((c) => collidingIds.add(c.id));
  }

  const seenElementIds = new Set<string>();
  const seenSceneIds = new Set<string>();
  const sceneNumberMap: Record<string, string> = {};
  let currentSceneId: string | null = null;
  let sceneOrder = 0;

  const resolvedElements: ClientScriptElement[] = [];

  for (let i = 0; i < incomingElements.length; i += 1) {
    const el = incomingElements[i];
    let safeElementId = el.id;
    if (seenElementIds.has(safeElementId) || collidingIds.has(safeElementId)) {
      safeElementId = createId();
      idRemap[el.id] = safeElementId;
    }
    seenElementIds.add(safeElementId);

    if (el.type === "scene_heading") {
      const parsed = parseSceneHeading(el.content);
      const candidateSceneId =
        el.sceneId &&
        existingSceneMap.has(el.sceneId) &&
        !seenSceneIds.has(el.sceneId)
          ? el.sceneId
          : null;

      const sceneNumStr =
        resolvedSettings.sceneNumberingRule === "auto_numeric"
          ? String(sceneOrder + 1)
          : candidateSceneId
            ? existingSceneMap.get(candidateSceneId)!.sceneNumber
            : String(sceneOrder + 1);

      if (candidateSceneId) {
        const existingScene = existingSceneMap.get(candidateSceneId)!;
        ctx.db
          .update(scenes)
          .set({
            heading: el.content.trim(),
            intExt: parsed.intExt,
            location: parsed.location,
            timeOfDay: parsed.timeOfDay,
            sceneNumber: sceneNumStr,
            sortOrder: sceneOrder,
            deletedAt: null,
            updatedAt: now,
            revisionClock: existingScene.revisionClock + 1,
          })
          .where(eq(scenes.id, candidateSceneId))
          .run();
        currentSceneId = candidateSceneId;
      } else {
        const newSceneId = createId();
        ctx.db
          .insert(scenes)
          .values({
            id: newSceneId,
            screenplayId: spId,
            heading: el.content.trim(),
            intExt: parsed.intExt,
            location: parsed.location,
            timeOfDay: parsed.timeOfDay,
            sceneNumber: sceneNumStr,
            sortOrder: sceneOrder,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        currentSceneId = newSceneId;
      }

      sceneNumberMap[currentSceneId] = sceneNumStr;
      seenSceneIds.add(currentSceneId);
      sceneOrder += 1;
    }

    resolvedElements.push({
      id: safeElementId,
      type: el.type,
      content: el.content,
      sortOrder: i,
      sceneId: currentSceneId,
      formattingAttrs: el.formattingAttrs ?? {},
      dualDialogueGroupId: el.dualDialogueGroupId ?? null,
      dualDialogueSide: normalizeDualSide(el.dualDialogueSide),
      revisionColor: normalizeRevisionColor(el.revisionColor),
      revisionMarked: Boolean(el.revisionMarked),
    });
  }

  const orphanSceneIds = existingScenes
    .filter((s) => !seenSceneIds.has(s.id) && s.deletedAt === null)
    .map((s) => s.id);
  if (orphanSceneIds.length > 0) {
    ctx.db
      .update(scenes)
      .set({ deletedAt: now, updatedAt: now })
      .where(inArray(scenes.id, orphanSceneIds))
      .run();
  }

  ctx.db
    .delete(scriptElements)
    .where(eq(scriptElements.screenplayId, spId))
    .run();

  if (resolvedElements.length > 0) {
    ctx.db
      .insert(scriptElements)
      .values(
        resolvedElements.map((re) => ({
          id: re.id,
          screenplayId: spId,
          sceneId: re.sceneId,
          type: re.type,
          content: re.content,
          sortOrder: re.sortOrder,
          formattingAttrsJson: JSON.stringify(re.formattingAttrs ?? {}),
          dualDialogueGroupId: re.dualDialogueGroupId ?? null,
          dualDialogueSide: re.dualDialogueSide ?? null,
          revisionColor: normalizeRevisionColor(re.revisionColor),
          revisionMarked: Boolean(re.revisionMarked),
          createdAt: now,
          updatedAt: now,
        }))
      )
      .run();
  }

  const metrics = paginateScreenplay(
    resolvedElements,
    resolvedSettings,
    sceneNumberMap
  );

  const currentSp = ctx.db
    .select({ revisionClock: screenplays.revisionClock })
    .from(screenplays)
    .where(eq(screenplays.id, spId))
    .get();

  ctx.db
    .update(screenplays)
    .set({
      ...(options?.title !== undefined ? { title: options.title } : {}),
      pageCount: metrics.pageCount,
      wordCount: metrics.wordCount,
      sceneCount: metrics.sceneCount,
      estimatedRuntimeMin: metrics.estimatedRuntimeMin,
      updatedAt: now,
      revisionClock: (currentSp?.revisionClock ?? 1) + 1,
    })
    .where(eq(screenplays.id, spId))
    .run();

  return idRemap;
}

export function saveScreenplayContent(
  ctx: ActiveVaultContext,
  input: SaveScreenplayContentInput
): SaveScreenplayContentResultDto {
  const { sp, proj } = assertOwnedScreenplay(ctx, input.screenplayId);
  const forceOverwrite = input.forceOverwrite ?? false;

  if (input.expectedUpdatedAt && !forceOverwrite) {
    const expectedMs = new Date(input.expectedUpdatedAt).getTime();
    const serverMs = new Date(sp.updatedAt).getTime();
    if (!Number.isNaN(expectedMs) && serverMs > expectedMs) {
      return {
        conflict: true,
        serverUpdatedAt: sp.updatedAt,
        serverElementCount: ctx.db
          .select({ id: scriptElements.id })
          .from(scriptElements)
          .where(eq(scriptElements.screenplayId, sp.id))
          .all().length,
        serverWordCount: sp.wordCount,
      };
    }
  }

  const settingsRow = ctx.db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, proj.id))
    .get();
  const resolvedSettings = resolveScreenplaySettings(
    sp.formatStandard || proj.scriptFormat,
    settingsRow
  );

  let idRemap: Record<string, string> = {};
  runInTransaction(ctx.sqlite, () => {
    idRemap = syncScenesAndElementsTx(
      ctx,
      sp.id,
      resolvedSettings,
      input.elements,
      { title: input.title }
    );
    autoSyncSpokenCharactersForScreenplayTx(ctx, proj.id, sp.id);
  });

  // Clear crash recovery file after successful persistent save
  clearRecoverySnapshot(ctx.paths.recoveryDir, "screenplay", sp.id);

  const workspace = getScreenplayWorkspace(ctx, sp.id);
  return {
    conflict: false,
    workspace,
    ...(Object.keys(idRemap).length > 0 ? { idRemap } : {}),
  };
}

export function updateSceneMeta(
  ctx: ActiveVaultContext,
  input: UpdateSceneMetaInput
): ScreenplayWorkspaceDto {
  const { sp } = assertOwnedScreenplay(ctx, input.screenplayId);
  const existing = ctx.db
    .select()
    .from(scenes)
    .where(
      and(
        eq(scenes.id, input.sceneId),
        eq(scenes.screenplayId, sp.id),
        isNull(scenes.deletedAt)
      )
    )
    .get();
  if (!existing) {
    throw new Error("Scene not found");
  }

  const now = new Date().toISOString();
  let nextHeading = input.heading !== undefined ? input.heading : existing.heading;
  let nextIntExt = input.intExt !== undefined ? input.intExt : existing.intExt;
  let nextLocation =
    input.location !== undefined ? input.location : existing.location;
  let nextTime =
    input.timeOfDay !== undefined ? input.timeOfDay : existing.timeOfDay;

  if (input.heading !== undefined) {
    const parsed = parseSceneHeading(input.heading);
    if (input.intExt === undefined && parsed.intExt) nextIntExt = parsed.intExt;
    if (input.location === undefined && parsed.location)
      nextLocation = parsed.location;
    if (input.timeOfDay === undefined && parsed.timeOfDay)
      nextTime = parsed.timeOfDay;
  } else if (
    input.intExt !== undefined ||
    input.location !== undefined ||
    input.timeOfDay !== undefined
  ) {
    nextHeading = buildSceneHeading(nextIntExt, nextLocation, nextTime);
  }

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .update(scenes)
      .set({
        sceneNumber: input.sceneNumber ?? existing.sceneNumber,
        heading: nextHeading,
        intExt: nextIntExt,
        location: nextLocation,
        timeOfDay: nextTime,
        synopsis: input.synopsis ?? existing.synopsis,
        notes: input.notes ?? existing.notes,
        actLabel: input.actLabel ?? existing.actLabel,
        updatedAt: now,
        revisionClock: existing.revisionClock + 1,
      })
      .where(eq(scenes.id, existing.id))
      .run();

    // Keep linked scene_heading ScriptElement synchronized
    if (nextHeading !== existing.heading) {
      ctx.db
        .update(scriptElements)
        .set({ content: nextHeading, updatedAt: now })
        .where(
          and(
            eq(scriptElements.screenplayId, sp.id),
            eq(scriptElements.sceneId, existing.id),
            eq(scriptElements.type, "scene_heading")
          )
        )
        .run();
    }
  });

  return getScreenplayWorkspace(ctx, sp.id);
}

export function reorderScenes(
  ctx: ActiveVaultContext,
  input: ReorderScenesInput
): ScreenplayWorkspaceDto {
  const { sp, proj } = assertOwnedScreenplay(ctx, input.screenplayId);
  const settingsRow = ctx.db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, proj.id))
    .get();
  const resolvedSettings = resolveScreenplaySettings(
    sp.formatStandard || proj.scriptFormat,
    settingsRow
  );

  const activeScenes = ctx.db
    .select()
    .from(scenes)
    .where(and(eq(scenes.screenplayId, sp.id), isNull(scenes.deletedAt)))
    .orderBy(asc(scenes.sortOrder))
    .all();

  const existingSceneMap = new Map(activeScenes.map((s) => [s.id, s]));
  const orderedIds = input.orderedSceneIds.filter((sid) =>
    existingSceneMap.has(sid)
  );
  for (const sc of activeScenes) {
    if (!orderedIds.includes(sc.id)) {
      orderedIds.push(sc.id);
    }
  }

  const allElements = ctx.db
    .select()
    .from(scriptElements)
    .where(eq(scriptElements.screenplayId, sp.id))
    .orderBy(asc(scriptElements.sortOrder))
    .all();

  const now = new Date().toISOString();

  runInTransaction(ctx.sqlite, () => {
    const sceneNumberMap: Record<string, string> = {};
    for (let i = 0; i < orderedIds.length; i += 1) {
      const sid = orderedIds[i];
      const existingScene = existingSceneMap.get(sid)!;
      const nextSceneNumber =
        resolvedSettings.sceneNumberingRule === "auto_numeric"
          ? String(i + 1)
          : existingScene.sceneNumber;
      sceneNumberMap[sid] = nextSceneNumber;

      ctx.db
        .update(scenes)
        .set({
          sortOrder: i,
          sceneNumber: nextSceneNumber,
          updatedAt: now,
          revisionClock: existingScene.revisionClock + 1,
        })
        .where(eq(scenes.id, sid))
        .run();
    }

    const headerElements = allElements.filter((e) => !e.sceneId);
    const byScene = new Map<string, typeof allElements>();
    for (const el of allElements) {
      if (!el.sceneId) continue;
      if (!byScene.has(el.sceneId)) byScene.set(el.sceneId, []);
      byScene.get(el.sceneId)!.push(el);
    }

    const reorderedElements: typeof allElements = [...headerElements];
    for (const sid of orderedIds) {
      const list = byScene.get(sid);
      if (list) reorderedElements.push(...list);
    }

    for (let i = 0; i < reorderedElements.length; i += 1) {
      const el = reorderedElements[i];
      if (el.sortOrder !== i) {
        ctx.db
          .update(scriptElements)
          .set({ sortOrder: i, updatedAt: now })
          .where(eq(scriptElements.id, el.id))
          .run();
      }
    }

    const clientElements: ClientScriptElement[] = reorderedElements.map(
      (e, idx) => ({
        ...mapElementRow(e),
        sortOrder: idx,
      })
    );
    const metrics = paginateScreenplay(
      clientElements,
      resolvedSettings,
      sceneNumberMap
    );

    ctx.db
      .update(screenplays)
      .set({
        pageCount: metrics.pageCount,
        wordCount: metrics.wordCount,
        sceneCount: metrics.sceneCount,
        estimatedRuntimeMin: metrics.estimatedRuntimeMin,
        updatedAt: now,
        revisionClock: sp.revisionClock + 1,
      })
      .where(eq(screenplays.id, sp.id))
      .run();
  });

  return getScreenplayWorkspace(ctx, sp.id);
}

export function listScreenplayVersions(
  ctx: ActiveVaultContext,
  input: ListScreenplayVersionsInput
): ScreenplayVersionDetailDto[] {
  const { sp } = assertOwnedScreenplay(ctx, input.screenplayId);
  const rows = ctx.db
    .select()
    .from(screenplayVersions)
    .where(eq(screenplayVersions.screenplayId, sp.id))
    .orderBy(desc(screenplayVersions.versionNumber))
    .all();

  const includeSnapshot = input.includeSnapshot ?? false;
  return rows.map((v) => ({
    id: v.id,
    screenplayId: v.screenplayId,
    versionNumber: v.versionNumber,
    label: v.label,
    revisionColor: normalizeRevisionColor(v.revisionColor),
    notes: v.notes,
    isCurrent: Boolean(v.isCurrent),
    createdAt: v.createdAt,
    ...(includeSnapshot
      ? { snapshot: safeJsonParse<ClientScriptElement[]>(v.snapshotJson, []) }
      : {}),
  }));
}

export function createScreenplayVersion(
  ctx: ActiveVaultContext,
  input: CreateScreenplayVersionInput
): ScreenplayVersionDetailDto[] {
  const { sp } = assertOwnedScreenplay(ctx, input.screenplayId);

  const elements = ctx.db
    .select()
    .from(scriptElements)
    .where(eq(scriptElements.screenplayId, sp.id))
    .orderBy(asc(scriptElements.sortOrder))
    .all();

  const latest = ctx.db
    .select({ versionNumber: screenplayVersions.versionNumber })
    .from(screenplayVersions)
    .where(eq(screenplayVersions.screenplayId, sp.id))
    .orderBy(desc(screenplayVersions.versionNumber))
    .limit(1)
    .get();

  const nextNumber = (latest?.versionNumber ?? 0) + 1;
  const markAsCurrent = input.markAsCurrent ?? true;
  const revisionColor = normalizeRevisionColor(input.revisionColor);
  const now = new Date().toISOString();
  const newVersionId = createId();

  const snapshot: SnapshotElement[] = elements.map((el) => ({
    id: el.id,
    type: el.type,
    content: el.content,
    sceneId: el.sceneId,
    dualDialogueGroupId: el.dualDialogueGroupId ?? null,
    dualDialogueSide: el.dualDialogueSide ?? null,
    revisionColor: normalizeRevisionColor(el.revisionColor),
    revisionMarked: Boolean(el.revisionMarked),
  }));

  runInTransaction(ctx.sqlite, () => {
    if (markAsCurrent) {
      ctx.db
        .update(screenplayVersions)
        .set({ isCurrent: false })
        .where(eq(screenplayVersions.screenplayId, sp.id))
        .run();
    }

    ctx.db
      .insert(screenplayVersions)
      .values({
        id: newVersionId,
        screenplayId: sp.id,
        versionNumber: nextNumber,
        label: input.label.trim(),
        revisionColor,
        notes: (input.notes ?? "").trim(),
        isCurrent: markAsCurrent,
        snapshotJson: JSON.stringify(snapshot),
        createdAt: now,
      })
      .run();

    if (markAsCurrent) {
      ctx.db
        .update(screenplays)
        .set({
          currentVersionId: newVersionId,
          updatedAt: now,
          revisionClock: sp.revisionClock + 1,
        })
        .where(eq(screenplays.id, sp.id))
        .run();
    }
  });

  return listScreenplayVersions(ctx, {
    screenplayId: sp.id,
    includeSnapshot: false,
  });
}

export function restoreScreenplayVersion(
  ctx: ActiveVaultContext,
  input: RestoreScreenplayVersionInput
): ScreenplayWorkspaceDto {
  const { sp, proj } = assertOwnedScreenplay(ctx, input.screenplayId);
  const targetVersion = ctx.db
    .select()
    .from(screenplayVersions)
    .where(
      and(
        eq(screenplayVersions.id, input.versionId),
        eq(screenplayVersions.screenplayId, sp.id)
      )
    )
    .get();
  if (!targetVersion) {
    throw new Error("Screenplay version not found");
  }

  const targetSnapshot = safeJsonParse<SnapshotElement[]>(
    targetVersion.snapshotJson,
    []
  );
  const settingsRow = ctx.db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, proj.id))
    .get();
  const resolvedSettings = resolveScreenplaySettings(
    sp.formatStandard || proj.scriptFormat,
    settingsRow
  );

  const liveElements = ctx.db
    .select()
    .from(scriptElements)
    .where(eq(scriptElements.screenplayId, sp.id))
    .orderBy(asc(scriptElements.sortOrder))
    .all();

  const latestVersion = ctx.db
    .select()
    .from(screenplayVersions)
    .where(eq(screenplayVersions.screenplayId, sp.id))
    .orderBy(desc(screenplayVersions.versionNumber))
    .limit(1)
    .get();

  const now = new Date().toISOString();

  runInTransaction(ctx.sqlite, () => {
    let nextNumber = (latestVersion?.versionNumber ?? 0) + 1;

    // Preserve current live draft as a non-destructive safety snapshot before restoring
    const liveSnapshot: SnapshotElement[] = liveElements.map((el) => ({
      id: el.id,
      type: el.type,
      content: el.content,
      sceneId: el.sceneId,
      dualDialogueGroupId: el.dualDialogueGroupId ?? null,
      dualDialogueSide: el.dualDialogueSide ?? null,
      revisionColor: normalizeRevisionColor(el.revisionColor),
      revisionMarked: Boolean(el.revisionMarked),
    }));

    const safetyDiffersFromLatest =
      !latestVersion ||
      latestVersion.snapshotJson !== JSON.stringify(liveSnapshot);

    if (safetyDiffersFromLatest) {
      ctx.db
        .insert(screenplayVersions)
        .values({
          id: createId(),
          screenplayId: sp.id,
          versionNumber: nextNumber,
          label: `Auto-backup before restore v${targetVersion.versionNumber}`,
          revisionColor: "white",
          notes: `Preserved automatically prior to restoring v${targetVersion.versionNumber} (${targetVersion.label}).`,
          isCurrent: false,
          snapshotJson: JSON.stringify(liveSnapshot),
          createdAt: now,
        })
        .run();
      nextNumber += 1;
    }

    ctx.db
      .update(screenplayVersions)
      .set({ isCurrent: false })
      .where(eq(screenplayVersions.screenplayId, sp.id))
      .run();

    const restoredVersionId = createId();
    ctx.db
      .insert(screenplayVersions)
      .values({
        id: restoredVersionId,
        screenplayId: sp.id,
        versionNumber: nextNumber,
        label: `Restored v${targetVersion.versionNumber}: ${targetVersion.label}`,
        revisionColor: normalizeRevisionColor(targetVersion.revisionColor),
        notes: targetVersion.notes,
        isCurrent: true,
        snapshotJson: targetVersion.snapshotJson,
        createdAt: now,
      })
      .run();

    syncScenesAndElementsTx(
      ctx,
      sp.id,
      resolvedSettings,
      targetSnapshot.map((el) => ({
        id: el.id || createId(),
        type: normalizeElementType(el.type),
        content: el.content ?? "",
        sceneId: el.sceneId ?? null,
        dualDialogueGroupId: el.dualDialogueGroupId ?? null,
        dualDialogueSide: normalizeDualSide(el.dualDialogueSide),
        revisionColor: normalizeRevisionColor(el.revisionColor),
        revisionMarked: Boolean(el.revisionMarked),
      }))
    );

    ctx.db
      .update(screenplays)
      .set({ currentVersionId: restoredVersionId, updatedAt: now })
      .where(eq(screenplays.id, sp.id))
      .run();
  });

  clearRecoverySnapshot(ctx.paths.recoveryDir, "screenplay", sp.id);
  return getScreenplayWorkspace(ctx, sp.id);
}

export function compareScreenplayVersions(
  ctx: ActiveVaultContext,
  input: CompareScreenplayVersionsInput
): CompareScreenplayResultDto {
  const { sp } = assertOwnedScreenplay(ctx, input.screenplayId);

  const liveElements = ctx.db
    .select()
    .from(scriptElements)
    .where(eq(scriptElements.screenplayId, sp.id))
    .orderBy(asc(scriptElements.sortOrder))
    .all()
    .map((e) => ({
      id: e.id,
      type: e.type,
      content: e.content,
      sceneId: e.sceneId,
    }));

  const resolveSnapshot = (
    versionId: string
  ): { label: string; elements: SnapshotElement[] } => {
    if (versionId === "current") {
      return { label: "Current Live Draft", elements: liveElements };
    }
    const ver = ctx.db
      .select()
      .from(screenplayVersions)
      .where(
        and(
          eq(screenplayVersions.id, versionId),
          eq(screenplayVersions.screenplayId, sp.id)
        )
      )
      .get();
    if (!ver) {
      throw new Error(`Version not found: ${versionId}`);
    }
    return {
      label: `v${ver.versionNumber} · ${ver.label}`,
      elements: safeJsonParse<SnapshotElement[]>(ver.snapshotJson, []),
    };
  };

  const base = resolveSnapshot(input.baseVersionId);
  const target = resolveSnapshot(input.targetVersionId);

  return {
    baseLabel: base.label,
    targetLabel: target.label,
    diff: compareScreenplaySnapshots(base.elements, target.elements),
  };
}

export function writeScreenplayRecovery(
  ctx: ActiveVaultContext,
  input: WriteScreenplayRecoveryInput
): { savedAt: string } {
  assertOwnedScreenplay(ctx, input.screenplayId);
  const savedAt = new Date().toISOString();
  writeRecoverySnapshot(ctx.paths.recoveryDir, {
    entityType: "screenplay",
    entityId: input.screenplayId,
    title: input.title,
    baseUpdatedAt: input.baseUpdatedAt,
    savedAt,
    payload: input.elements,
  });
  return { savedAt };
}

export function clearScreenplayRecovery(
  ctx: ActiveVaultContext,
  input: ClearScreenplayRecoveryInput
): { cleared: true } {
  clearRecoverySnapshot(ctx.paths.recoveryDir, "screenplay", input.screenplayId);
  return { cleared: true };
}
