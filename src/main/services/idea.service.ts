import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { ProjectDetailDto } from "@shared/contracts/project.contract";
import type {
  ConvertIdeaInput,
  CreateIdeaInput,
  IdeaDto,
  ListIdeasInput,
  UpdateIdeaInput,
} from "@shared/contracts/story.contract";
import {
  buildDefaultProjectSettings,
  defaultStructureForProjectType,
  isEpisodicProjectType,
  type ScriptFormat,
} from "@shared/domain/enums";
import {
  ideas,
  projects,
  projectSettings,
  screenplays,
  screenplayVersions,
  seasons,
  storyBibles,
  users,
} from "@main/database/schema";
import { runInTransaction } from "@main/database/transaction";
import { getProjectDetail } from "@main/services/project.service";
import { includesViCI } from "@main/services/text-search";
import type { ActiveVaultContext } from "@main/services/vault.service";

function mapIdeaDto(
  row: typeof ideas.$inferSelect,
  projectTitleMap: Map<string, string>
): IdeaDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    projectTitle: row.projectId ? projectTitleMap.get(row.projectId) ?? null : null,
    title: row.title,
    coreConcept: row.coreConcept,
    inspiration: row.inspiration,
    genre: row.genre,
    theme: row.theme,
    notes: row.notes,
    isFavorite: row.isFavorite,
    category: row.category,
    convertedProjectId: row.convertedProjectId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listIdeas(
  ctx: ActiveVaultContext,
  input?: ListIdeasInput
): IdeaDto[] {
  const rows = ctx.db
    .select()
    .from(ideas)
    .where(and(eq(ideas.workspaceId, ctx.workspaceId), isNull(ideas.deletedAt)))
    .orderBy(desc(ideas.isFavorite), desc(ideas.updatedAt))
    .all();

  const projRows = ctx.db
    .select({ id: projects.id, title: projects.title })
    .from(projects)
    .where(eq(projects.workspaceId, ctx.workspaceId))
    .all();
  const projectMap = new Map(projRows.map((p) => [p.id, p.title]));

  const q = (input?.q ?? "").trim();
  const category = (input?.category ?? "").trim();
  const favoriteOnly = input?.favoriteOnly ?? false;
  const projectId = (input?.projectId ?? "").trim();

  return rows
    .filter((item) => {
      if (favoriteOnly && !item.isFavorite) return false;
      if (category && category !== "all" && item.category !== category) {
        return false;
      }
      if (projectId && projectId !== "all" && item.projectId !== projectId) {
        return false;
      }
      if (
        q &&
        !includesViCI(item.title, q) &&
        !includesViCI(item.coreConcept, q) &&
        !includesViCI(item.genre, q) &&
        !includesViCI(item.theme, q) &&
        !includesViCI(item.notes, q)
      ) {
        return false;
      }
      return true;
    })
    .map((item) => mapIdeaDto(item, projectMap));
}

export function createIdea(
  ctx: ActiveVaultContext,
  input: CreateIdeaInput
): IdeaDto {
  const now = new Date().toISOString();
  const id = createId();

  ctx.db
    .insert(ideas)
    .values({
      id,
      workspaceId: ctx.workspaceId,
      projectId: input.projectId ?? null,
      title: input.title,
      coreConcept: input.coreConcept ?? "",
      inspiration: input.inspiration ?? "",
      genre: input.genre ?? "",
      theme: input.theme ?? "",
      notes: input.notes ?? "",
      category: input.category ?? "general",
      isFavorite: input.isFavorite ?? false,
      createdAt: now,
      updatedAt: now,
      revisionClock: 1,
    })
    .run();

  const created = ctx.db.select().from(ideas).where(eq(ideas.id, id)).get()!;
  const projMap = new Map<string, string>();
  if (created.projectId) {
    const p = ctx.db
      .select({ id: projects.id, title: projects.title })
      .from(projects)
      .where(eq(projects.id, created.projectId))
      .get();
    if (p) projMap.set(p.id, p.title);
  }
  return mapIdeaDto(created, projMap);
}

export function updateIdea(
  ctx: ActiveVaultContext,
  input: UpdateIdeaInput
): IdeaDto {
  const existing = ctx.db
    .select()
    .from(ideas)
    .where(
      and(
        eq(ideas.id, input.id),
        eq(ideas.workspaceId, ctx.workspaceId),
        isNull(ideas.deletedAt)
      )
    )
    .get();
  if (!existing) throw new Error("Idea not found");

  const now = new Date().toISOString();
  ctx.db
    .update(ideas)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.coreConcept !== undefined
        ? { coreConcept: input.coreConcept }
        : {}),
      ...(input.inspiration !== undefined
        ? { inspiration: input.inspiration }
        : {}),
      ...(input.genre !== undefined ? { genre: input.genre } : {}),
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.isFavorite !== undefined
        ? { isFavorite: input.isFavorite }
        : {}),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(ideas.id, existing.id))
    .run();

  const updated = ctx.db
    .select()
    .from(ideas)
    .where(eq(ideas.id, existing.id))
    .get()!;
  const projMap = new Map<string, string>();
  if (updated.projectId) {
    const p = ctx.db
      .select({ id: projects.id, title: projects.title })
      .from(projects)
      .where(eq(projects.id, updated.projectId))
      .get();
    if (p) projMap.set(p.id, p.title);
  }
  return mapIdeaDto(updated, projMap);
}

export function deleteIdea(
  ctx: ActiveVaultContext,
  ideaId: string
): { deleted: true } {
  const existing = ctx.db
    .select()
    .from(ideas)
    .where(and(eq(ideas.id, ideaId), eq(ideas.workspaceId, ctx.workspaceId)))
    .get();
  if (!existing) throw new Error("Idea not found");

  const now = new Date().toISOString();
  ctx.db
    .update(ideas)
    .set({
      deletedAt: now,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(ideas.id, existing.id))
    .run();
  return { deleted: true };
}

export function convertIdeaToProject(
  ctx: ActiveVaultContext,
  input: ConvertIdeaInput
): { project: ProjectDetailDto; idea: IdeaDto } {
  const idea = ctx.db
    .select()
    .from(ideas)
    .where(
      and(
        eq(ideas.id, input.id),
        eq(ideas.workspaceId, ctx.workspaceId),
        isNull(ideas.deletedAt)
      )
    )
    .get();
  if (!idea) throw new Error("Idea not found");

  const user = ctx.db
    .select()
    .from(users)
    .where(eq(users.id, ctx.userId))
    .get();

  const resolvedProjectType = input.projectType ?? "feature_film";
  const resolvedFormat: ScriptFormat =
    input.scriptFormat ??
    (user?.defaultScriptFormat === "vietnamese_custom"
      ? "vietnamese_custom"
      : "international");
  const writingLang = user?.defaultWritingLanguage || "vi";
  const defaults = buildDefaultProjectSettings(resolvedFormat);

  const now = new Date().toISOString();
  const projectId = createId();

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .insert(projects)
      .values({
        id: projectId,
        workspaceId: ctx.workspaceId,
        title: idea.title,
        projectType: resolvedProjectType,
        genre: idea.genre,
        writingLanguage: writingLang,
        scriptFormat: resolvedFormat,
        shortDescription: idea.coreConcept,
        logline: idea.coreConcept.slice(0, 500),
        status: "in_development",
        structureType: defaultStructureForProjectType(resolvedProjectType),
        customStructureJson: "{}",
        isArchived: false,
        lastOpenedAt: now,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
        deviceId: "",
      })
      .run();

    ctx.db
      .insert(projectSettings)
      .values({
        id: createId(),
        projectId,
        paperSize: defaults.paperSize,
        fontFamily: defaults.fontFamily,
        fontSizePt: defaults.fontSizePt,
        lineHeight: defaults.lineHeight,
        marginsJson: defaults.marginsJson,
        sceneNumberingRule: defaults.sceneNumberingRule,
        headingStyleRule: defaults.headingStyleRule,
        vietnameseFormatConfigJson: defaults.vietnameseFormatConfigJson,
        minutesPerPageEstimate: defaults.minutesPerPageEstimate,
        customElementsJson: "[]",
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    ctx.db
      .insert(storyBibles)
      .values({
        id: createId(),
        projectId,
        mainTheme: idea.theme,
        worldOverview: idea.notes,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    if (isEpisodicProjectType(resolvedProjectType)) {
      ctx.db
        .insert(seasons)
        .values({
          id: createId(),
          projectId,
          seasonNumber: 1,
          title: writingLang === "en" ? "Season 1" : "Mùa 1",
          sortOrder: 1,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();
    } else {
      const screenplayId = createId();
      const versionId = createId();
      ctx.db
        .insert(screenplays)
        .values({
          id: screenplayId,
          projectId,
          title: idea.title,
          formatStandard: resolvedFormat,
          currentVersionId: versionId,
          createdAt: now,
          updatedAt: now,
          revisionClock: 1,
        })
        .run();

      ctx.db
        .insert(screenplayVersions)
        .values({
          id: versionId,
          screenplayId,
          versionNumber: 1,
          label: "Draft 1",
          revisionColor: "white",
          isCurrent: true,
          snapshotJson: "[]",
          createdAt: now,
        })
        .run();
    }

    ctx.db
      .update(ideas)
      .set({
        projectId,
        convertedProjectId: projectId,
        updatedAt: now,
        revisionClock: idea.revisionClock + 1,
      })
      .where(eq(ideas.id, idea.id))
      .run();
  });

  const project = getProjectDetail(ctx, projectId)!;
  const updatedIdea = ctx.db
    .select()
    .from(ideas)
    .where(eq(ideas.id, idea.id))
    .get()!;
  return {
    project,
    idea: mapIdeaDto(updatedIdea, new Map([[projectId, project.title]])),
  };
}
