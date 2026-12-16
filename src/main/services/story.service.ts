import { createId } from "@paralleldrive/cuid2";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type {
  CreateBeatInput,
  CreateNoteInput,
  CreateStoryArcInput,
  CreateStoryElementInput,
  CreateStructureInput,
  CreateTimelineEventInput,
  NoteDto,
  ReorderBeatsInput,
  SaveSynopsisSlotInput,
  StoryArcDto,
  StoryBeatDto,
  StoryBibleDto,
  StoryElementDto,
  StoryHubOverviewDto,
  StoryStructureDto,
  SynopsisSlotDto,
  TimelineEventDto,
  UpdateBeatInput,
  UpdateNoteInput,
  UpdateStoryArcInput,
  UpdateStoryBibleInput,
  UpdateStoryElementInput,
  UpdateStructureInput,
  UpdateTimelineEventInput,
} from "@shared/contracts/story.contract";
import { safeJsonParse } from "@shared/domain/enums";
import {
  buildStructureSectionsPreset,
  SYNOPSIS_SLOTS,
  type StoryBibleCustomSection,
  type StoryStructureSection,
  type SynopsisSlot,
} from "@shared/domain/story-templates";
import {
  attachTagToEntity,
  detachTagFromEntity,
  findOrCreateTag,
  listTagsForEntity,
} from "@main/database/repositories/tag.repository";
import {
  characters,
  documents,
  documentVersions,
  episodes,
  notes,
  projects,
  scenes,
  screenplays,
  seasons,
  storyArcs,
  storyBeats,
  storyBibles,
  storyElements,
  storyStructures,
  tagRelations,
  tags,
  timelineEvents,
} from "@main/database/schema";
import { runInTransaction } from "@main/database/transaction";
import type { ActiveVaultContext } from "@main/services/vault.service";

function assertOwnedProject(ctx: ActiveVaultContext, projectId: string) {
  const proj = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.id, projectId),
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.deletedAt)
      )
    )
    .get();
  if (!proj) throw new Error("Project not found");
  return proj;
}

function slotMetaKey(slot: SynopsisSlot): string {
  return `story_slot:${slot}`;
}

function ensureSynopsisSlots(
  ctx: ActiveVaultContext,
  projectId: string,
  projectLogline: string
): SynopsisSlotDto[] {
  const existingDocs = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, ctx.workspaceId),
        eq(documents.projectId, projectId),
        isNull(documents.deletedAt)
      )
    )
    .all()
    .filter((d) => d.formatMetaJson.includes("story_slot:"));

  const bySlot = new Map<SynopsisSlot, typeof existingDocs[number]>();
  for (const d of existingDocs) {
    for (const s of SYNOPSIS_SLOTS) {
      if (d.formatMetaJson.includes(slotMetaKey(s))) {
        bySlot.set(s, d);
      }
    }
  }

  const now = new Date().toISOString();
  for (const slot of SYNOPSIS_SLOTS) {
    if (!bySlot.has(slot)) {
      const initialContent = slot === "logline" ? projectLogline : "";
      const docId = createId();
      runInTransaction(ctx.sqlite, () => {
        ctx.db
          .insert(documents)
          .values({
            id: docId,
            workspaceId: ctx.workspaceId,
            projectId,
            docType: "synopsis",
            title: slot,
            content: initialContent,
            formatMetaJson: JSON.stringify({
              storySlot: slot,
              tag: slotMetaKey(slot),
            }),
            currentRevision: 1,
            createdAt: now,
            updatedAt: now,
            revisionClock: 1,
          })
          .run();

        ctx.db
          .insert(documentVersions)
          .values({
            id: createId(),
            documentId: docId,
            versionNumber: 1,
            label: "v1",
            content: initialContent,
            createdAt: now,
          })
          .run();
      });

      const created = ctx.db
        .select()
        .from(documents)
        .where(eq(documents.id, docId))
        .get()!;
      bySlot.set(slot, created);
    }
  }

  return SYNOPSIS_SLOTS.map((slot) => {
    const doc = bySlot.get(slot)!;
    const versions = ctx.db
      .select()
      .from(documentVersions)
      .where(eq(documentVersions.documentId, doc.id))
      .orderBy(desc(documentVersions.versionNumber))
      .all();

    return {
      slot,
      documentId: doc.id,
      content: doc.content,
      currentRevision: doc.currentRevision,
      updatedAt: doc.updatedAt,
      versions,
    };
  });
}

function ensureStoryBible(
  ctx: ActiveVaultContext,
  projectId: string
): typeof storyBibles.$inferSelect {
  const existing = ctx.db
    .select()
    .from(storyBibles)
    .where(eq(storyBibles.projectId, projectId))
    .get();
  if (existing) return existing;

  const now = new Date().toISOString();
  const id = createId();
  ctx.db
    .insert(storyBibles)
    .values({
      id,
      projectId,
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();
  return ctx.db.select().from(storyBibles).where(eq(storyBibles.id, id)).get()!;
}

function mapBibleDto(row: typeof storyBibles.$inferSelect): StoryBibleDto {
  return {
    id: row.id,
    projectId: row.projectId,
    worldOverview: row.worldOverview,
    spatialSetting: row.spatialSetting,
    temporalSetting: row.temporalSetting,
    history: row.history,
    worldRules: row.worldRules,
    culture: row.culture,
    society: row.society,
    politics: row.politics,
    scienceTech: row.scienceTech,
    specialLaws: row.specialLaws,
    mainTheme: row.mainTheme,
    subThemes: row.subThemes,
    message: row.message,
    ideologicalConflict: row.ideologicalConflict,
    storyRules: row.storyRules,
    powerLimits: row.powerLimits,
    supernaturalLaws: row.supernaturalLaws,
    specialConditions: row.specialConditions,
    nonNegotiableCanon: row.nonNegotiableCanon,
    customSections: safeJsonParse<StoryBibleCustomSection[]>(
      row.customSectionsJson,
      []
    ),
    updatedAt: row.updatedAt,
  };
}

function mapElementDto(row: typeof storyElements.$inferSelect): StoryElementDto {
  return {
    id: row.id,
    storyBibleId: row.storyBibleId,
    projectId: row.projectId,
    category: row.category,
    title: row.title,
    summary: row.summary,
    content: row.content,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt,
  };
}

function mapArcDto(row: typeof storyArcs.$inferSelect): StoryArcDto {
  return {
    id: row.id,
    projectId: row.projectId,
    seasonId: row.seasonId,
    characterId: row.characterId,
    title: row.title,
    arcType: row.arcType,
    summary: row.summary,
    startingState: row.startingState,
    turningPoint: row.turningPoint,
    endingState: row.endingState,
    status: row.status,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt,
  };
}

function mapStructureDto(
  row: typeof storyStructures.$inferSelect
): StoryStructureDto {
  return {
    id: row.id,
    projectId: row.projectId,
    episodeId: row.episodeId,
    templateType: row.templateType,
    name: row.name,
    description: row.description,
    sections: safeJsonParse<StoryStructureSection[]>(row.sectionsJson, []),
    updatedAt: row.updatedAt,
  };
}

function mapBeatDto(row: typeof storyBeats.$inferSelect): StoryBeatDto {
  return {
    id: row.id,
    projectId: row.projectId,
    storyStructureId: row.storyStructureId,
    storyArcId: row.storyArcId,
    episodeId: row.episodeId,
    sceneId: row.sceneId,
    sectionKey: row.sectionKey,
    title: row.title,
    description: row.description,
    storyFunction: row.storyFunction,
    conflict: row.conflict,
    emotionalChange: row.emotionalChange,
    characterIds: safeJsonParse<string[]>(row.characterIdsJson, []),
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt,
  };
}

function mapTimelineDto(
  row: typeof timelineEvents.$inferSelect
): TimelineEventDto {
  return {
    id: row.id,
    projectId: row.projectId,
    episodeId: row.episodeId,
    sceneId: row.sceneId,
    title: row.title,
    description: row.description,
    storyDateLabel: row.storyDateLabel,
    chronologyOrder: row.chronologyOrder,
    narrativeOrder: row.narrativeOrder,
    location: row.location,
    characterIds: safeJsonParse<string[]>(row.characterIdsJson, []),
    storylineTrack: row.storylineTrack,
    notes: row.notes,
    updatedAt: row.updatedAt,
  };
}

function mapNoteDto(ctx: ActiveVaultContext, row: typeof notes.$inferSelect): NoteDto {
  const noteTags = listTagsForEntity(ctx.db, "note", row.id).map((t) => t.name);
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    episodeId: row.episodeId,
    characterId: row.characterId,
    sceneId: row.sceneId,
    storyElementId: row.storyElementId,
    title: row.title,
    content: row.content,
    chapterOrAct: row.chapterOrAct,
    sourceUrl: row.sourceUrl,
    sourceCitation: row.sourceCitation,
    category: row.category,
    tags: noteTags,
    updatedAt: row.updatedAt,
  };
}

export function getStoryHub(
  ctx: ActiveVaultContext,
  projectId: string
): StoryHubOverviewDto {
  const project = assertOwnedProject(ctx, projectId);
  const synopsisSlots = ensureSynopsisSlots(ctx, project.id, project.logline);
  const bible = ensureStoryBible(ctx, project.id);

  const elements = ctx.db
    .select()
    .from(storyElements)
    .where(
      and(eq(storyElements.projectId, project.id), isNull(storyElements.deletedAt))
    )
    .orderBy(asc(storyElements.sortOrder), asc(storyElements.createdAt))
    .all();

  const arcs = ctx.db
    .select()
    .from(storyArcs)
    .where(and(eq(storyArcs.projectId, project.id), isNull(storyArcs.deletedAt)))
    .orderBy(asc(storyArcs.sortOrder), asc(storyArcs.createdAt))
    .all();

  const structures = ctx.db
    .select()
    .from(storyStructures)
    .where(eq(storyStructures.projectId, project.id))
    .orderBy(asc(storyStructures.createdAt))
    .all();

  const beats = ctx.db
    .select()
    .from(storyBeats)
    .where(eq(storyBeats.projectId, project.id))
    .orderBy(asc(storyBeats.sortOrder), asc(storyBeats.createdAt))
    .all();

  const events = ctx.db
    .select()
    .from(timelineEvents)
    .where(eq(timelineEvents.projectId, project.id))
    .orderBy(asc(timelineEvents.chronologyOrder), asc(timelineEvents.createdAt))
    .all();

  const projectNotes = ctx.db
    .select()
    .from(notes)
    .where(
      and(
        eq(notes.workspaceId, ctx.workspaceId),
        eq(notes.projectId, project.id),
        isNull(notes.deletedAt)
      )
    )
    .orderBy(desc(notes.updatedAt))
    .all();

  const projScreenplays = ctx.db
    .select({ id: screenplays.id })
    .from(screenplays)
    .where(and(eq(screenplays.projectId, project.id), isNull(screenplays.deletedAt)))
    .all();
  const spIds = new Set(projScreenplays.map((s) => s.id));

  const sceneOptions = ctx.db
    .select({
      id: scenes.id,
      screenplayId: scenes.screenplayId,
      sceneNumber: scenes.sceneNumber,
      heading: scenes.heading,
      sortOrder: scenes.sortOrder,
    })
    .from(scenes)
    .where(isNull(scenes.deletedAt))
    .orderBy(asc(scenes.sortOrder))
    .all()
    .filter((sc) => spIds.has(sc.screenplayId))
    .map((sc) => ({
      id: sc.id,
      sceneNumber: sc.sceneNumber,
      heading: sc.heading,
    }));

  const episodeOptions = ctx.db
    .select({
      id: episodes.id,
      episodeNumber: episodes.episodeNumber,
      title: episodes.title,
    })
    .from(episodes)
    .where(and(eq(episodes.projectId, project.id), isNull(episodes.deletedAt)))
    .orderBy(asc(episodes.sortOrder))
    .all();

  const seasonOptions = ctx.db
    .select({
      id: seasons.id,
      seasonNumber: seasons.seasonNumber,
      title: seasons.title,
    })
    .from(seasons)
    .where(and(eq(seasons.projectId, project.id), isNull(seasons.deletedAt)))
    .orderBy(asc(seasons.sortOrder))
    .all();

  const characterOptions = ctx.db
    .select({
      id: characters.id,
      name: characters.name,
    })
    .from(characters)
    .where(
      and(
        eq(characters.workspaceId, ctx.workspaceId),
        eq(characters.projectId, project.id),
        isNull(characters.deletedAt)
      )
    )
    .orderBy(asc(characters.name))
    .all();

  return {
    project: {
      id: project.id,
      title: project.title,
      projectType: project.projectType,
      logline: project.logline,
    },
    synopsisSlots,
    storyBible: mapBibleDto(bible),
    storyElements: elements.map(mapElementDto),
    storyArcs: arcs.map(mapArcDto),
    structures: structures.map(mapStructureDto),
    beats: beats.map(mapBeatDto),
    timelineEvents: events.map(mapTimelineDto),
    notes: projectNotes.map((n) => mapNoteDto(ctx, n)),
    sceneOptions,
    episodeOptions,
    seasonOptions,
    characterOptions,
  };
}

export function saveSynopsisSlot(
  ctx: ActiveVaultContext,
  input: SaveSynopsisSlotInput
): SynopsisSlotDto {
  const project = assertOwnedProject(ctx, input.projectId);
  const slots = ensureSynopsisSlots(ctx, project.id, project.logline);
  const target = slots.find((s) => s.slot === input.slot);
  if (!target) throw new Error("Synopsis slot not found");

  const doc = ctx.db
    .select()
    .from(documents)
    .where(eq(documents.id, target.documentId))
    .get()!;

  const latestVersion = ctx.db
    .select()
    .from(documentVersions)
    .where(eq(documentVersions.documentId, doc.id))
    .orderBy(desc(documentVersions.versionNumber))
    .limit(1)
    .get();

  const now = new Date().toISOString();
  let finalContent = input.content ?? doc.content;

  runInTransaction(ctx.sqlite, () => {
    if (input.restoreVersionId) {
      const versionToRestore = ctx.db
        .select()
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.id, input.restoreVersionId),
            eq(documentVersions.documentId, doc.id)
          )
        )
        .get();
      if (!versionToRestore) throw new Error("Synopsis version not found");

      const nextRev =
        (latestVersion?.versionNumber ?? doc.currentRevision) + 1;
      finalContent = versionToRestore.content;

      ctx.db
        .insert(documentVersions)
        .values({
          id: createId(),
          documentId: doc.id,
          versionNumber: nextRev,
          label: `Restored from v${versionToRestore.versionNumber}`,
          content: finalContent,
          createdAt: now,
        })
        .run();

      ctx.db
        .update(documents)
        .set({
          content: finalContent,
          currentRevision: nextRev,
          updatedAt: now,
          revisionClock: doc.revisionClock + 1,
        })
        .where(eq(documents.id, doc.id))
        .run();
    } else {
      let nextRev = doc.currentRevision;
      if (input.createVersion) {
        nextRev = (latestVersion?.versionNumber ?? doc.currentRevision) + 1;
        ctx.db
          .insert(documentVersions)
          .values({
            id: createId(),
            documentId: doc.id,
            versionNumber: nextRev,
            label: input.versionLabel?.trim() || `v${nextRev}`,
            content: finalContent,
            createdAt: now,
          })
          .run();
      }

      ctx.db
        .update(documents)
        .set({
          content: finalContent,
          currentRevision: nextRev,
          updatedAt: now,
          revisionClock: doc.revisionClock + 1,
        })
        .where(eq(documents.id, doc.id))
        .run();
    }

    if (input.slot === "logline") {
      ctx.db
        .update(projects)
        .set({
          logline: finalContent.slice(0, 1000),
          updatedAt: now,
          revisionClock: project.revisionClock + 1,
        })
        .where(eq(projects.id, project.id))
        .run();
    }
  });

  const refreshed = ensureSynopsisSlots(ctx, project.id, finalContent).find(
    (s) => s.slot === input.slot
  )!;
  return refreshed;
}

export function updateStoryBible(
  ctx: ActiveVaultContext,
  input: UpdateStoryBibleInput
): StoryBibleDto {
  assertOwnedProject(ctx, input.projectId);
  const bible = ensureStoryBible(ctx, input.projectId);
  const now = new Date().toISOString();

  ctx.db
    .update(storyBibles)
    .set({
      ...(input.worldOverview !== undefined
        ? { worldOverview: input.worldOverview }
        : {}),
      ...(input.spatialSetting !== undefined
        ? { spatialSetting: input.spatialSetting }
        : {}),
      ...(input.temporalSetting !== undefined
        ? { temporalSetting: input.temporalSetting }
        : {}),
      ...(input.history !== undefined ? { history: input.history } : {}),
      ...(input.worldRules !== undefined
        ? { worldRules: input.worldRules }
        : {}),
      ...(input.culture !== undefined ? { culture: input.culture } : {}),
      ...(input.society !== undefined ? { society: input.society } : {}),
      ...(input.politics !== undefined ? { politics: input.politics } : {}),
      ...(input.scienceTech !== undefined
        ? { scienceTech: input.scienceTech }
        : {}),
      ...(input.specialLaws !== undefined
        ? { specialLaws: input.specialLaws }
        : {}),
      ...(input.mainTheme !== undefined ? { mainTheme: input.mainTheme } : {}),
      ...(input.subThemes !== undefined ? { subThemes: input.subThemes } : {}),
      ...(input.message !== undefined ? { message: input.message } : {}),
      ...(input.ideologicalConflict !== undefined
        ? { ideologicalConflict: input.ideologicalConflict }
        : {}),
      ...(input.storyRules !== undefined
        ? { storyRules: input.storyRules }
        : {}),
      ...(input.powerLimits !== undefined
        ? { powerLimits: input.powerLimits }
        : {}),
      ...(input.supernaturalLaws !== undefined
        ? { supernaturalLaws: input.supernaturalLaws }
        : {}),
      ...(input.specialConditions !== undefined
        ? { specialConditions: input.specialConditions }
        : {}),
      ...(input.nonNegotiableCanon !== undefined
        ? { nonNegotiableCanon: input.nonNegotiableCanon }
        : {}),
      ...(input.customSections !== undefined
        ? { customSectionsJson: JSON.stringify(input.customSections) }
        : {}),
      updatedAt: now,
      revisionClock: bible.revisionClock + 1,
    })
    .where(eq(storyBibles.id, bible.id))
    .run();

  const updated = ctx.db
    .select()
    .from(storyBibles)
    .where(eq(storyBibles.id, bible.id))
    .get()!;
  return mapBibleDto(updated);
}

// --- Story Elements ---
export function createStoryElement(
  ctx: ActiveVaultContext,
  input: CreateStoryElementInput
): StoryElementDto {
  assertOwnedProject(ctx, input.projectId);
  const bible = ensureStoryBible(ctx, input.projectId);
  const existingCount = ctx.db
    .select({ id: storyElements.id })
    .from(storyElements)
    .where(
      and(
        eq(storyElements.projectId, input.projectId),
        isNull(storyElements.deletedAt)
      )
    )
    .all().length;

  const now = new Date().toISOString();
  const id = createId();
  ctx.db
    .insert(storyElements)
    .values({
      id,
      storyBibleId: bible.id,
      projectId: input.projectId,
      category: input.category ?? "worldbuilding",
      title: input.title,
      summary: input.summary ?? "",
      content: input.content ?? "",
      metadataJson: "{}",
      sortOrder: input.sortOrder ?? existingCount,
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();

  return mapElementDto(
    ctx.db.select().from(storyElements).where(eq(storyElements.id, id)).get()!
  );
}

export function updateStoryElement(
  ctx: ActiveVaultContext,
  input: UpdateStoryElementInput
): StoryElementDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(storyElements)
    .where(
      and(
        eq(storyElements.id, input.id),
        eq(storyElements.projectId, input.projectId),
        isNull(storyElements.deletedAt)
      )
    )
    .get();
  if (!existing) throw new Error("Story element not found");

  const now = new Date().toISOString();
  ctx.db
    .update(storyElements)
    .set({
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      ...(input.content !== undefined ? { content: input.content } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(storyElements.id, existing.id))
    .run();

  return mapElementDto(
    ctx.db
      .select()
      .from(storyElements)
      .where(eq(storyElements.id, existing.id))
      .get()!
  );
}

export function deleteStoryElement(
  ctx: ActiveVaultContext,
  projectId: string,
  id: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const existing = ctx.db
    .select()
    .from(storyElements)
    .where(
      and(eq(storyElements.id, id), eq(storyElements.projectId, projectId))
    )
    .get();
  if (!existing) throw new Error("Story element not found");

  const now = new Date().toISOString();
  ctx.db
    .update(storyElements)
    .set({
      deletedAt: now,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(storyElements.id, existing.id))
    .run();
  return { deleted: true };
}

// --- Story Arcs ---
export function createStoryArc(
  ctx: ActiveVaultContext,
  input: CreateStoryArcInput
): StoryArcDto {
  assertOwnedProject(ctx, input.projectId);
  const existingCount = ctx.db
    .select({ id: storyArcs.id })
    .from(storyArcs)
    .where(
      and(eq(storyArcs.projectId, input.projectId), isNull(storyArcs.deletedAt))
    )
    .all().length;

  const now = new Date().toISOString();
  const id = createId();
  ctx.db
    .insert(storyArcs)
    .values({
      id,
      projectId: input.projectId,
      seasonId: input.seasonId ?? null,
      characterId: input.characterId ?? null,
      title: input.title,
      arcType: input.arcType ?? "main",
      summary: input.summary ?? "",
      startingState: input.startingState ?? "",
      turningPoint: input.turningPoint ?? "",
      endingState: input.endingState ?? "",
      status: input.status ?? "planned",
      sortOrder: existingCount,
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();

  return mapArcDto(
    ctx.db.select().from(storyArcs).where(eq(storyArcs.id, id)).get()!
  );
}

export function updateStoryArc(
  ctx: ActiveVaultContext,
  input: UpdateStoryArcInput
): StoryArcDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(storyArcs)
    .where(
      and(
        eq(storyArcs.id, input.id),
        eq(storyArcs.projectId, input.projectId),
        isNull(storyArcs.deletedAt)
      )
    )
    .get();
  if (!existing) throw new Error("Story arc not found");

  const now = new Date().toISOString();
  ctx.db
    .update(storyArcs)
    .set({
      ...(input.seasonId !== undefined ? { seasonId: input.seasonId } : {}),
      ...(input.characterId !== undefined
        ? { characterId: input.characterId }
        : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.arcType !== undefined ? { arcType: input.arcType } : {}),
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      ...(input.startingState !== undefined
        ? { startingState: input.startingState }
        : {}),
      ...(input.turningPoint !== undefined
        ? { turningPoint: input.turningPoint }
        : {}),
      ...(input.endingState !== undefined
        ? { endingState: input.endingState }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(storyArcs.id, existing.id))
    .run();

  return mapArcDto(
    ctx.db.select().from(storyArcs).where(eq(storyArcs.id, existing.id)).get()!
  );
}

export function deleteStoryArc(
  ctx: ActiveVaultContext,
  projectId: string,
  id: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const existing = ctx.db
    .select()
    .from(storyArcs)
    .where(and(eq(storyArcs.id, id), eq(storyArcs.projectId, projectId)))
    .get();
  if (!existing) throw new Error("Story arc not found");

  const now = new Date().toISOString();
  ctx.db
    .update(storyArcs)
    .set({
      deletedAt: now,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(storyArcs.id, existing.id))
    .run();
  return { deleted: true };
}

// --- Story Structures ---
export function createStoryStructure(
  ctx: ActiveVaultContext,
  input: CreateStructureInput
): StoryStructureDto {
  assertOwnedProject(ctx, input.projectId);
  const templateType = input.templateType ?? "three_act";
  const sections =
    input.sections ??
    buildStructureSectionsPreset(templateType, input.locale ?? "vi");

  const now = new Date().toISOString();
  const id = createId();
  ctx.db
    .insert(storyStructures)
    .values({
      id,
      projectId: input.projectId,
      episodeId: input.episodeId ?? null,
      templateType,
      name: input.name,
      description: input.description ?? "",
      sectionsJson: JSON.stringify(sections),
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();

  return mapStructureDto(
    ctx.db.select().from(storyStructures).where(eq(storyStructures.id, id)).get()!
  );
}

export function updateStoryStructure(
  ctx: ActiveVaultContext,
  input: UpdateStructureInput
): StoryStructureDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(storyStructures)
    .where(
      and(
        eq(storyStructures.id, input.id),
        eq(storyStructures.projectId, input.projectId)
      )
    )
    .get();
  if (!existing) throw new Error("Story structure not found");

  const now = new Date().toISOString();
  ctx.db
    .update(storyStructures)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.sections !== undefined
        ? { sectionsJson: JSON.stringify(input.sections) }
        : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(storyStructures.id, existing.id))
    .run();

  return mapStructureDto(
    ctx.db
      .select()
      .from(storyStructures)
      .where(eq(storyStructures.id, existing.id))
      .get()!
  );
}

export function deleteStoryStructure(
  ctx: ActiveVaultContext,
  projectId: string,
  id: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const res = ctx.db
    .delete(storyStructures)
    .where(
      and(eq(storyStructures.id, id), eq(storyStructures.projectId, projectId))
    )
    .run();
  if (res.changes === 0) throw new Error("Story structure not found");
  return { deleted: true };
}

// --- Story Beats ---
export function createStoryBeat(
  ctx: ActiveVaultContext,
  input: CreateBeatInput
): StoryBeatDto {
  assertOwnedProject(ctx, input.projectId);
  const existingCount = ctx.db
    .select({ id: storyBeats.id })
    .from(storyBeats)
    .where(eq(storyBeats.projectId, input.projectId))
    .all().length;

  const now = new Date().toISOString();
  const id = createId();
  ctx.db
    .insert(storyBeats)
    .values({
      id,
      projectId: input.projectId,
      storyStructureId: input.storyStructureId ?? null,
      storyArcId: input.storyArcId ?? null,
      episodeId: input.episodeId ?? null,
      sceneId: input.sceneId ?? null,
      sectionKey: input.sectionKey ?? "",
      title: input.title,
      description: input.description ?? "",
      storyFunction: input.storyFunction ?? "",
      conflict: input.conflict ?? "",
      emotionalChange: input.emotionalChange ?? "",
      characterIdsJson: JSON.stringify(input.characterIds ?? []),
      sortOrder: existingCount,
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();

  return mapBeatDto(
    ctx.db.select().from(storyBeats).where(eq(storyBeats.id, id)).get()!
  );
}

export function updateStoryBeat(
  ctx: ActiveVaultContext,
  input: UpdateBeatInput
): StoryBeatDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(storyBeats)
    .where(
      and(eq(storyBeats.id, input.id), eq(storyBeats.projectId, input.projectId))
    )
    .get();
  if (!existing) throw new Error("Story beat not found");

  const now = new Date().toISOString();
  ctx.db
    .update(storyBeats)
    .set({
      ...(input.storyStructureId !== undefined
        ? { storyStructureId: input.storyStructureId }
        : {}),
      ...(input.storyArcId !== undefined
        ? { storyArcId: input.storyArcId }
        : {}),
      ...(input.episodeId !== undefined ? { episodeId: input.episodeId } : {}),
      ...(input.sceneId !== undefined ? { sceneId: input.sceneId } : {}),
      ...(input.sectionKey !== undefined
        ? { sectionKey: input.sectionKey }
        : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.storyFunction !== undefined
        ? { storyFunction: input.storyFunction }
        : {}),
      ...(input.conflict !== undefined ? { conflict: input.conflict } : {}),
      ...(input.emotionalChange !== undefined
        ? { emotionalChange: input.emotionalChange }
        : {}),
      ...(input.characterIds !== undefined
        ? { characterIdsJson: JSON.stringify(input.characterIds) }
        : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(storyBeats.id, existing.id))
    .run();

  return mapBeatDto(
    ctx.db.select().from(storyBeats).where(eq(storyBeats.id, existing.id)).get()!
  );
}

export function deleteStoryBeat(
  ctx: ActiveVaultContext,
  projectId: string,
  id: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const res = ctx.db
    .delete(storyBeats)
    .where(and(eq(storyBeats.id, id), eq(storyBeats.projectId, projectId)))
    .run();
  if (res.changes === 0) throw new Error("Story beat not found");
  return { deleted: true };
}

export function reorderStoryBeats(
  ctx: ActiveVaultContext,
  input: ReorderBeatsInput
): StoryBeatDto[] {
  assertOwnedProject(ctx, input.projectId);
  const now = new Date().toISOString();

  runInTransaction(ctx.sqlite, () => {
    input.orderedBeatIds.forEach((beatId, index) => {
      const nextSection = input.sectionKeyById?.[beatId];
      ctx.db
        .update(storyBeats)
        .set({
          sortOrder: index,
          ...(nextSection !== undefined ? { sectionKey: nextSection } : {}),
          updatedAt: now,
        })
        .where(
          and(
            eq(storyBeats.id, beatId),
            eq(storyBeats.projectId, input.projectId)
          )
        )
        .run();
    });
  });

  return ctx.db
    .select()
    .from(storyBeats)
    .where(eq(storyBeats.projectId, input.projectId))
    .orderBy(asc(storyBeats.sortOrder), asc(storyBeats.createdAt))
    .all()
    .map(mapBeatDto);
}

// --- Timeline Events ---
export function createTimelineEvent(
  ctx: ActiveVaultContext,
  input: CreateTimelineEventInput
): TimelineEventDto {
  assertOwnedProject(ctx, input.projectId);
  const existingCount = ctx.db
    .select({ id: timelineEvents.id })
    .from(timelineEvents)
    .where(eq(timelineEvents.projectId, input.projectId))
    .all().length;

  const now = new Date().toISOString();
  const id = createId();
  ctx.db
    .insert(timelineEvents)
    .values({
      id,
      projectId: input.projectId,
      episodeId: input.episodeId ?? null,
      sceneId: input.sceneId ?? null,
      title: input.title,
      description: input.description ?? "",
      storyDateLabel: input.storyDateLabel ?? "",
      chronologyOrder: input.chronologyOrder ?? existingCount + 1,
      narrativeOrder: input.narrativeOrder ?? existingCount + 1,
      location: input.location ?? "",
      characterIdsJson: JSON.stringify(input.characterIds ?? []),
      storylineTrack: input.storylineTrack ?? "main",
      notes: input.notes ?? "",
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();

  return mapTimelineDto(
    ctx.db
      .select()
      .from(timelineEvents)
      .where(eq(timelineEvents.id, id))
      .get()!
  );
}

export function updateTimelineEvent(
  ctx: ActiveVaultContext,
  input: UpdateTimelineEventInput
): TimelineEventDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(timelineEvents)
    .where(
      and(
        eq(timelineEvents.id, input.id),
        eq(timelineEvents.projectId, input.projectId)
      )
    )
    .get();
  if (!existing) throw new Error("Timeline event not found");

  const now = new Date().toISOString();
  ctx.db
    .update(timelineEvents)
    .set({
      ...(input.episodeId !== undefined ? { episodeId: input.episodeId } : {}),
      ...(input.sceneId !== undefined ? { sceneId: input.sceneId } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.storyDateLabel !== undefined
        ? { storyDateLabel: input.storyDateLabel }
        : {}),
      ...(input.chronologyOrder !== undefined
        ? { chronologyOrder: input.chronologyOrder }
        : {}),
      ...(input.narrativeOrder !== undefined
        ? { narrativeOrder: input.narrativeOrder }
        : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.characterIds !== undefined
        ? { characterIdsJson: JSON.stringify(input.characterIds) }
        : {}),
      ...(input.storylineTrack !== undefined
        ? { storylineTrack: input.storylineTrack }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(timelineEvents.id, existing.id))
    .run();

  return mapTimelineDto(
    ctx.db
      .select()
      .from(timelineEvents)
      .where(eq(timelineEvents.id, existing.id))
      .get()!
  );
}

export function deleteTimelineEvent(
  ctx: ActiveVaultContext,
  projectId: string,
  id: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const res = ctx.db
    .delete(timelineEvents)
    .where(
      and(eq(timelineEvents.id, id), eq(timelineEvents.projectId, projectId))
    )
    .run();
  if (res.changes === 0) throw new Error("Timeline event not found");
  return { deleted: true };
}

// --- Notes ---
function syncNoteTags(
  ctx: ActiveVaultContext,
  noteId: string,
  tagNames: string[]
): void {
  const normalized = Array.from(
    new Set(tagNames.map((t) => t.trim()).filter(Boolean))
  );
  const existingRels = ctx.db
    .select({ tagId: tagRelations.tagId, name: tags.name })
    .from(tagRelations)
    .innerJoin(tags, eq(tagRelations.tagId, tags.id))
    .where(
      and(eq(tagRelations.entityType, "note"), eq(tagRelations.entityId, noteId))
    )
    .all();

  for (const rel of existingRels) {
    if (!normalized.includes(rel.name)) {
      detachTagFromEntity(ctx.db, rel.tagId, "note", noteId);
    }
  }

  for (const name of normalized) {
    const tag = findOrCreateTag(ctx.db, ctx.workspaceId, name);
    attachTagToEntity(ctx.db, tag.id, "note", noteId);
  }
}

export function createNote(
  ctx: ActiveVaultContext,
  input: CreateNoteInput
): NoteDto {
  assertOwnedProject(ctx, input.projectId);
  const now = new Date().toISOString();
  const id = createId();

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .insert(notes)
      .values({
        id,
        workspaceId: ctx.workspaceId,
        projectId: input.projectId,
        episodeId: input.episodeId ?? null,
        characterId: input.characterId ?? null,
        sceneId: input.sceneId ?? null,
        storyElementId: input.storyElementId ?? null,
        title: input.title,
        content: input.content ?? "",
        chapterOrAct: input.chapterOrAct ?? "",
        sourceUrl: input.sourceUrl ?? "",
        sourceCitation: input.sourceCitation ?? "",
        category: input.category ?? "general",
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    if (input.tags && input.tags.length > 0) {
      syncNoteTags(ctx, id, input.tags);
    }
  });

  return mapNoteDto(
    ctx,
    ctx.db.select().from(notes).where(eq(notes.id, id)).get()!
  );
}

export function updateNote(
  ctx: ActiveVaultContext,
  input: UpdateNoteInput
): NoteDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(notes)
    .where(
      and(
        eq(notes.id, input.id),
        eq(notes.workspaceId, ctx.workspaceId),
        eq(notes.projectId, input.projectId),
        isNull(notes.deletedAt)
      )
    )
    .get();
  if (!existing) throw new Error("Note not found");

  const now = new Date().toISOString();
  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .update(notes)
      .set({
        ...(input.episodeId !== undefined
          ? { episodeId: input.episodeId }
          : {}),
        ...(input.characterId !== undefined
          ? { characterId: input.characterId }
          : {}),
        ...(input.sceneId !== undefined ? { sceneId: input.sceneId } : {}),
        ...(input.storyElementId !== undefined
          ? { storyElementId: input.storyElementId }
          : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.chapterOrAct !== undefined
          ? { chapterOrAct: input.chapterOrAct }
          : {}),
        ...(input.sourceUrl !== undefined
          ? { sourceUrl: input.sourceUrl }
          : {}),
        ...(input.sourceCitation !== undefined
          ? { sourceCitation: input.sourceCitation }
          : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        updatedAt: now,
        revisionClock: existing.revisionClock + 1,
      })
      .where(eq(notes.id, existing.id))
      .run();

    if (input.tags !== undefined) {
      syncNoteTags(ctx, existing.id, input.tags);
    }
  });

  return mapNoteDto(
    ctx,
    ctx.db.select().from(notes).where(eq(notes.id, existing.id)).get()!
  );
}

export function deleteNote(
  ctx: ActiveVaultContext,
  projectId: string,
  id: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  const existing = ctx.db
    .select()
    .from(notes)
    .where(
      and(
        eq(notes.id, id),
        eq(notes.workspaceId, ctx.workspaceId),
        eq(notes.projectId, projectId)
      )
    )
    .get();
  if (!existing) throw new Error("Note not found");

  const now = new Date().toISOString();
  ctx.db
    .update(notes)
    .set({
      deletedAt: now,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(notes.id, existing.id))
    .run();
  return { deleted: true };
}
