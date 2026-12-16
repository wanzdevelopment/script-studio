import { createId } from "@paralleldrive/cuid2";
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import type {
  CharacterAppearanceDto,
  CharacterDetailDto,
  CharacterRelationshipDto,
  CreateCharacterInput,
  CreateRelationshipInput,
  ProjectCharactersHubDto,
  SyncSceneCharacterLinksInput,
  UniverseCharacterCandidateDto,
  UpdateCharacterInput,
  UpdateRelationshipInput,
} from "@shared/contracts/character-continuity.contract";
import { safeJsonParse } from "@shared/domain/enums";
import { normalizeCharacterCueName } from "@shared/domain/screenplay";
import {
  CharacterDevelopmentProfileSchema,
  CharacterPhysicalProfileSchema,
  CharacterPsychologicalProfileSchema,
  RELATIONSHIP_TYPES,
  type RelationshipType,
} from "@shared/domain/story-templates";
import {
  characterRelationships,
  characters,
  projectCharacters,
  projects,
  sceneCharacters,
  scenes,
  screenplays,
  scriptElements,
} from "@main/database/schema";
import { runInTransaction } from "@main/database/transaction";
import type { ActiveVaultContext } from "@main/services/vault.service";

function normalizeNameKey(raw: string): string {
  return raw.normalize("NFC").trim().toLocaleLowerCase("vi");
}

function buildAssetUrl(attachmentId: string | null | undefined): string | null {
  return attachmentId ? `ss-asset://attachment/${attachmentId}` : null;
}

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
  if (!proj) {
    throw new Error("Project not found");
  }
  return proj;
}

function normalizeRelType(raw: string): RelationshipType {
  if ((RELATIONSHIP_TYPES as readonly string[]).includes(raw)) {
    return raw as RelationshipType;
  }
  return "custom";
}

export function listProjectCharacterRows(
  ctx: ActiveVaultContext,
  projectId: string
): Array<typeof characters.$inferSelect> {
  const directRows = ctx.db
    .select()
    .from(characters)
    .where(
      and(
        eq(characters.workspaceId, ctx.workspaceId),
        eq(characters.projectId, projectId),
        isNull(characters.deletedAt)
      )
    )
    .orderBy(asc(characters.name))
    .all();

  const linkedRows = ctx.db
    .select({ ch: characters })
    .from(projectCharacters)
    .innerJoin(characters, eq(projectCharacters.characterId, characters.id))
    .where(
      and(
        eq(projectCharacters.projectId, projectId),
        eq(characters.workspaceId, ctx.workspaceId),
        isNull(characters.deletedAt)
      )
    )
    .all()
    .map((r) => r.ch);

  const merged = new Map<string, typeof characters.$inferSelect>();
  for (const r of directRows) merged.set(r.id, r);
  for (const r of linkedRows) merged.set(r.id, r);

  return Array.from(merged.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "vi")
  );
}

/**
 * Automatically associates spoken Character cues in screenplay elements with registered project characters.
 * Additive only: inserts missing scene_characters rows so manually tagged silent characters are preserved.
 */
export function autoSyncSpokenCharactersForScreenplayTx(
  ctx: ActiveVaultContext,
  projectId: string,
  screenplayId: string
): number {
  const projChars = listProjectCharacterRows(ctx, projectId);
  if (projChars.length === 0) return 0;

  const charIdsByKey = new Map<string, string[]>();
  const registerKey = (key: string, charId: string) => {
    if (!key) return;
    if (!charIdsByKey.has(key)) charIdsByKey.set(key, []);
    const list = charIdsByKey.get(key)!;
    if (!list.includes(charId)) list.push(charId);
  };

  for (const ch of projChars) {
    registerKey(normalizeNameKey(ch.name), ch.id);
    if (ch.nickname.trim()) {
      registerKey(normalizeNameKey(ch.nickname), ch.id);
    }
  }

  const cueElements = ctx.db
    .select({
      sceneId: scriptElements.sceneId,
      content: scriptElements.content,
    })
    .from(scriptElements)
    .where(
      and(
        eq(scriptElements.screenplayId, screenplayId),
        eq(scriptElements.type, "character")
      )
    )
    .all();

  const activeSceneSet = new Set(
    ctx.db
      .select({ id: scenes.id })
      .from(scenes)
      .where(and(eq(scenes.screenplayId, screenplayId), isNull(scenes.deletedAt)))
      .all()
      .map((s) => s.id)
  );

  const pairs = new Map<string, { sceneId: string; characterId: string }>();
  for (const cue of cueElements) {
    if (!cue.sceneId || !activeSceneSet.has(cue.sceneId)) continue;
    const normalizedCue = normalizeNameKey(normalizeCharacterCueName(cue.content));
    const matchedIds = charIdsByKey.get(normalizedCue);
    if (!matchedIds) continue;
    for (const characterId of matchedIds) {
      pairs.set(`${cue.sceneId}:${characterId}`, {
        sceneId: cue.sceneId,
        characterId,
      });
    }
  }

  if (pairs.size === 0) return 0;

  const now = new Date().toISOString();
  let inserted = 0;
  for (const pair of pairs.values()) {
    const res = ctx.db
      .insert(sceneCharacters)
      .values({
        id: createId(),
        sceneId: pair.sceneId,
        characterId: pair.characterId,
        createdAt: now,
      })
      .onConflictDoNothing()
      .run();
    inserted += Number(res.changes ?? 0);
  }
  return inserted;
}

function mapCharacterDto(
  row: typeof characters.$inferSelect,
  projectId: string,
  appearances: CharacterAppearanceDto[]
): CharacterDetailDto {
  return {
    id: row.id,
    ownerProjectId: row.projectId,
    isLinkedFromOtherProject: row.projectId !== projectId,
    name: row.name,
    nickname: row.nickname,
    age: row.age,
    gender: row.gender,
    occupation: row.occupation,
    role: row.role,
    species: row.species,
    firstAppearance: row.firstAppearance,
    avatarAttachmentId: row.avatarAttachmentId,
    avatarAssetUrl: buildAssetUrl(row.avatarAttachmentId),
    isUniverseShared: Boolean(row.isUniverseShared),
    universeTag: row.universeTag,
    physicalProfile: CharacterPhysicalProfileSchema.parse(
      safeJsonParse(row.physicalProfileJson, {})
    ),
    psychologicalProfile: CharacterPsychologicalProfileSchema.parse(
      safeJsonParse(row.psychologicalProfileJson, {})
    ),
    developmentProfile: CharacterDevelopmentProfileSchema.parse(
      safeJsonParse(row.developmentProfileJson, {})
    ),
    appearances,
    updatedAt: row.updatedAt,
  };
}

export function computeCharacterAppearancesMap(
  ctx: ActiveVaultContext,
  projectId: string,
  charRows: Array<typeof characters.$inferSelect>
): Map<string, CharacterAppearanceDto[]> {
  const result = new Map<string, CharacterAppearanceDto[]>();
  for (const ch of charRows) result.set(ch.id, []);
  if (charRows.length === 0) return result;

  const spRows = ctx.db
    .select()
    .from(screenplays)
    .where(and(eq(screenplays.projectId, projectId), isNull(screenplays.deletedAt)))
    .all();
  if (spRows.length === 0) return result;

  const spById = new Map(spRows.map((sp) => [sp.id, sp]));
  const spIds = spRows.map((s) => s.id);

  const sceneRows = ctx.db
    .select()
    .from(scenes)
    .where(and(inArray(scenes.screenplayId, spIds), isNull(scenes.deletedAt)))
    .orderBy(asc(scenes.sortOrder))
    .all();
  if (sceneRows.length === 0) return result;

  const sceneById = new Map(sceneRows.map((sc) => [sc.id, sc]));
  const sceneIds = sceneRows.map((sc) => sc.id);

  const seenPerChar = new Map<string, Set<string>>();
  for (const ch of charRows) seenPerChar.set(ch.id, new Set());

  const addAppearance = (characterId: string, sceneId: string) => {
    const sc = sceneById.get(sceneId);
    if (!sc) return;
    const sp = spById.get(sc.screenplayId);
    if (!sp) return;
    const seen = seenPerChar.get(characterId);
    if (!seen || seen.has(sceneId)) return;
    seen.add(sceneId);
    result.get(characterId)!.push({
      sceneId: sc.id,
      sceneNumber: sc.sceneNumber,
      heading: sc.heading,
      screenplayId: sp.id,
      screenplayTitle: sp.title,
      episodeId: sp.episodeId,
    });
  };

  // 1. Explicit scene_characters links
  const scLinks = ctx.db
    .select({
      sceneId: sceneCharacters.sceneId,
      characterId: sceneCharacters.characterId,
    })
    .from(sceneCharacters)
    .where(inArray(sceneCharacters.sceneId, sceneIds))
    .all();

  for (const link of scLinks) {
    if (result.has(link.characterId)) {
      addAppearance(link.characterId, link.sceneId);
    }
  }

  // 2. Spoken dialogue character cues matched by normalized name/nickname
  const charIdsByKey = new Map<string, string[]>();
  const regKey = (k: string, id: string) => {
    if (!k) return;
    if (!charIdsByKey.has(k)) charIdsByKey.set(k, []);
    const arr = charIdsByKey.get(k)!;
    if (!arr.includes(id)) arr.push(id);
  };
  for (const ch of charRows) {
    regKey(normalizeNameKey(ch.name), ch.id);
    if (ch.nickname.trim()) regKey(normalizeNameKey(ch.nickname), ch.id);
  }

  const cueEls = ctx.db
    .select({
      sceneId: scriptElements.sceneId,
      content: scriptElements.content,
    })
    .from(scriptElements)
    .where(
      and(
        inArray(scriptElements.screenplayId, spIds),
        eq(scriptElements.type, "character")
      )
    )
    .all();

  for (const el of cueEls) {
    if (!el.sceneId) continue;
    const key = normalizeNameKey(normalizeCharacterCueName(el.content));
    const ids = charIdsByKey.get(key);
    if (!ids) continue;
    for (const cid of ids) addAppearance(cid, el.sceneId);
  }

  return result;
}

export function getProjectCharactersHub(
  ctx: ActiveVaultContext,
  projectId: string
): ProjectCharactersHubDto {
  assertOwnedProject(ctx, projectId);

  const charRows = listProjectCharacterRows(ctx, projectId);
  const appearancesMap = computeCharacterAppearancesMap(
    ctx,
    projectId,
    charRows
  );

  const dtos = charRows.map((row) =>
    mapCharacterDto(row, projectId, appearancesMap.get(row.id) ?? [])
  );

  const linkedIds = new Set(charRows.map((c) => c.id));
  const universeRows = ctx.db
    .select({
      id: characters.id,
      name: characters.name,
      role: characters.role,
      universeTag: characters.universeTag,
      ownerProjectId: characters.projectId,
    })
    .from(characters)
    .where(
      and(
        eq(characters.workspaceId, ctx.workspaceId),
        eq(characters.isUniverseShared, true),
        isNull(characters.deletedAt)
      )
    )
    .orderBy(asc(characters.name))
    .all();

  const universeCharacters: UniverseCharacterCandidateDto[] = universeRows.filter(
    (u) => !linkedIds.has(u.id)
  );

  const relRows = ctx.db
    .select()
    .from(characterRelationships)
    .where(eq(characterRelationships.projectId, projectId))
    .all();

  const charById = new Map(
    charRows.map((c) => [c.id, { id: c.id, name: c.name, role: c.role }])
  );

  const relationships: CharacterRelationshipDto[] = [];
  for (const rel of relRows) {
    const src = charById.get(rel.sourceCharacterId);
    const tgt = charById.get(rel.targetCharacterId);
    if (!src || !tgt) continue;
    relationships.push({
      id: rel.id,
      projectId: rel.projectId,
      sourceCharacterId: rel.sourceCharacterId,
      targetCharacterId: rel.targetCharacterId,
      relationshipType: normalizeRelType(rel.relationshipType),
      customLabel: rel.customLabel,
      description: rel.description,
      isBidirectional: Boolean(rel.isBidirectional),
      sourceCharacter: src,
      targetCharacter: tgt,
      updatedAt: rel.updatedAt,
    });
  }

  return {
    projectId,
    characters: dtos,
    universeCharacters,
    relationships,
  };
}

export function createOrLinkCharacter(
  ctx: ActiveVaultContext,
  input: CreateCharacterInput
): CharacterDetailDto {
  assertOwnedProject(ctx, input.projectId);
  const now = new Date().toISOString();

  if (input.linkExistingCharacterId) {
    const target = ctx.db
      .select()
      .from(characters)
      .where(
        and(
          eq(characters.id, input.linkExistingCharacterId),
          eq(characters.workspaceId, ctx.workspaceId),
          isNull(characters.deletedAt)
        )
      )
      .get();
    if (!target) {
      throw new Error("Target character not found");
    }
    if (!target.isUniverseShared && target.projectId !== input.projectId) {
      throw new Error("Character is not shared across the universe");
    }

    ctx.db
      .insert(projectCharacters)
      .values({
        id: createId(),
        projectId: input.projectId,
        characterId: target.id,
        createdAt: now,
      })
      .onConflictDoNothing()
      .run();

    const hub = getProjectCharactersHub(ctx, input.projectId);
    const linked = hub.characters.find((c) => c.id === target.id);
    if (!linked) {
      throw new Error("Failed to link universe character");
    }
    return linked;
  }

  const name = (input.name ?? "").trim();
  if (!name) {
    throw new Error("Character name is required");
  }

  const charId = createId();
  ctx.db
    .insert(characters)
    .values({
      id: charId,
      workspaceId: ctx.workspaceId,
      projectId: input.projectId,
      name,
      nickname: (input.nickname ?? "").trim(),
      age: (input.age ?? "").trim(),
      gender: (input.gender ?? "").trim(),
      occupation: (input.occupation ?? "").trim(),
      role: (input.role ?? "supporting").trim() || "supporting",
      isUniverseShared: Boolean(input.isUniverseShared),
      universeTag: (input.universeTag ?? "").trim(),
      physicalProfileJson: JSON.stringify(CharacterPhysicalProfileSchema.parse({})),
      psychologicalProfileJson: JSON.stringify(
        CharacterPsychologicalProfileSchema.parse({})
      ),
      developmentProfileJson: JSON.stringify(
        CharacterDevelopmentProfileSchema.parse({})
      ),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  const row = ctx.db
    .select()
    .from(characters)
    .where(eq(characters.id, charId))
    .get()!;

  const appearancesMap = computeCharacterAppearancesMap(ctx, input.projectId, [row]);
  return mapCharacterDto(row, input.projectId, appearancesMap.get(row.id) ?? []);
}

function assertProjectAccessibleCharacter(
  ctx: ActiveVaultContext,
  projectId: string,
  characterId: string
): typeof characters.$inferSelect {
  assertOwnedProject(ctx, projectId);
  const projChars = listProjectCharacterRows(ctx, projectId);
  const found = projChars.find((c) => c.id === characterId);
  if (!found) {
    throw new Error("Character not found in project");
  }
  return found;
}

export function updateCharacter(
  ctx: ActiveVaultContext,
  input: UpdateCharacterInput
): CharacterDetailDto {
  const existing = assertProjectAccessibleCharacter(ctx, input.projectId, input.id);
  const now = new Date().toISOString();

  ctx.db
    .update(characters)
    .set({
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.nickname !== undefined
        ? { nickname: input.nickname.trim() }
        : {}),
      ...(input.age !== undefined ? { age: input.age.trim() } : {}),
      ...(input.gender !== undefined ? { gender: input.gender.trim() } : {}),
      ...(input.occupation !== undefined
        ? { occupation: input.occupation.trim() }
        : {}),
      ...(input.role !== undefined ? { role: input.role.trim() } : {}),
      ...(input.species !== undefined ? { species: input.species.trim() } : {}),
      ...(input.firstAppearance !== undefined
        ? { firstAppearance: input.firstAppearance.trim() }
        : {}),
      ...(input.avatarAttachmentId !== undefined
        ? { avatarAttachmentId: input.avatarAttachmentId }
        : {}),
      ...(input.isUniverseShared !== undefined
        ? { isUniverseShared: input.isUniverseShared }
        : {}),
      ...(input.universeTag !== undefined
        ? { universeTag: input.universeTag.trim() }
        : {}),
      ...(input.physicalProfile !== undefined
        ? { physicalProfileJson: JSON.stringify(input.physicalProfile) }
        : {}),
      ...(input.psychologicalProfile !== undefined
        ? {
            psychologicalProfileJson: JSON.stringify(
              input.psychologicalProfile
            ),
          }
        : {}),
      ...(input.developmentProfile !== undefined
        ? { developmentProfileJson: JSON.stringify(input.developmentProfile) }
        : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(characters.id, existing.id))
    .run();

  const updated = ctx.db
    .select()
    .from(characters)
    .where(eq(characters.id, existing.id))
    .get()!;
  const appearancesMap = computeCharacterAppearancesMap(
    ctx,
    input.projectId,
    [updated]
  );
  return mapCharacterDto(
    updated,
    input.projectId,
    appearancesMap.get(updated.id) ?? []
  );
}

export function deleteCharacter(
  ctx: ActiveVaultContext,
  projectId: string,
  characterId: string
): { deleted: true; unlinkedOnly: boolean } {
  const existing = assertProjectAccessibleCharacter(ctx, projectId, characterId);
  const now = new Date().toISOString();

  // If shared from another project, only unlink from this project!
  if (existing.projectId !== projectId) {
    runInTransaction(ctx.sqlite, () => {
      ctx.db
        .delete(projectCharacters)
        .where(
          and(
            eq(projectCharacters.projectId, projectId),
            eq(projectCharacters.characterId, characterId)
          )
        )
        .run();

      ctx.db
        .delete(characterRelationships)
        .where(
          and(
            eq(characterRelationships.projectId, projectId),
            eq(characterRelationships.sourceCharacterId, characterId)
          )
        )
        .run();

      ctx.db
        .delete(characterRelationships)
        .where(
          and(
            eq(characterRelationships.projectId, projectId),
            eq(characterRelationships.targetCharacterId, characterId)
          )
        )
        .run();
    });
    return { deleted: true, unlinkedOnly: true };
  }

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .update(characters)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(characters.id, characterId))
      .run();

    ctx.db
      .delete(projectCharacters)
      .where(eq(projectCharacters.characterId, characterId))
      .run();

    ctx.db
      .delete(characterRelationships)
      .where(
        and(
          eq(characterRelationships.projectId, projectId),
          eq(characterRelationships.sourceCharacterId, characterId)
        )
      )
      .run();

    ctx.db
      .delete(characterRelationships)
      .where(
        and(
          eq(characterRelationships.projectId, projectId),
          eq(characterRelationships.targetCharacterId, characterId)
        )
      )
      .run();
  });

  return { deleted: true, unlinkedOnly: false };
}

export function syncSceneCharacterLinks(
  ctx: ActiveVaultContext,
  input: SyncSceneCharacterLinksInput
): { sceneId: string; characterIds: string[] } {
  const sp = ctx.db
    .select()
    .from(screenplays)
    .where(
      and(
        eq(screenplays.id, input.screenplayId),
        isNull(screenplays.deletedAt)
      )
    )
    .get();
  if (!sp) throw new Error("Screenplay not found");

  assertOwnedProject(ctx, sp.projectId);

  const sc = ctx.db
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
  if (!sc) throw new Error("Scene not found");

  const validIds = new Set(
    listProjectCharacterRows(ctx, sp.projectId).map((c) => c.id)
  );
  const filteredIds = Array.from(new Set(input.characterIds)).filter((id) =>
    validIds.has(id)
  );

  const now = new Date().toISOString();
  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .delete(sceneCharacters)
      .where(eq(sceneCharacters.sceneId, sc.id))
      .run();

    if (filteredIds.length > 0) {
      ctx.db
        .insert(sceneCharacters)
        .values(
          filteredIds.map((characterId) => ({
            id: createId(),
            sceneId: sc.id,
            characterId,
            createdAt: now,
          }))
        )
        .run();
    }
  });

  return { sceneId: sc.id, characterIds: filteredIds };
}

export function createRelationship(
  ctx: ActiveVaultContext,
  input: CreateRelationshipInput
): CharacterRelationshipDto {
  assertOwnedProject(ctx, input.projectId);
  if (input.sourceCharacterId === input.targetCharacterId) {
    throw new Error("Source and target character must be different");
  }

  const src = assertProjectAccessibleCharacter(
    ctx,
    input.projectId,
    input.sourceCharacterId
  );
  const tgt = assertProjectAccessibleCharacter(
    ctx,
    input.projectId,
    input.targetCharacterId
  );

  const id = createId();
  const now = new Date().toISOString();
  const relationshipType = input.relationshipType ?? "friendship";
  const customLabel = (input.customLabel ?? "").trim();
  const description = (input.description ?? "").trim();
  const isBidirectional = input.isBidirectional ?? true;

  ctx.db
    .insert(characterRelationships)
    .values({
      id,
      projectId: input.projectId,
      sourceCharacterId: src.id,
      targetCharacterId: tgt.id,
      relationshipType,
      customLabel,
      description,
      isBidirectional,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return {
    id,
    projectId: input.projectId,
    sourceCharacterId: src.id,
    targetCharacterId: tgt.id,
    relationshipType,
    customLabel,
    description,
    isBidirectional,
    sourceCharacter: { id: src.id, name: src.name, role: src.role },
    targetCharacter: { id: tgt.id, name: tgt.name, role: tgt.role },
    updatedAt: now,
  };
}

export function updateRelationship(
  ctx: ActiveVaultContext,
  input: UpdateRelationshipInput
): CharacterRelationshipDto {
  assertOwnedProject(ctx, input.projectId);
  const existing = ctx.db
    .select()
    .from(characterRelationships)
    .where(
      and(
        eq(characterRelationships.id, input.id),
        eq(characterRelationships.projectId, input.projectId)
      )
    )
    .get();
  if (!existing) throw new Error("Relationship not found");

  const now = new Date().toISOString();
  ctx.db
    .update(characterRelationships)
    .set({
      ...(input.relationshipType !== undefined
        ? { relationshipType: input.relationshipType }
        : {}),
      ...(input.customLabel !== undefined
        ? { customLabel: input.customLabel.trim() }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description.trim() }
        : {}),
      ...(input.isBidirectional !== undefined
        ? { isBidirectional: input.isBidirectional }
        : {}),
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(characterRelationships.id, existing.id))
    .run();

  const updated = ctx.db
    .select()
    .from(characterRelationships)
    .where(eq(characterRelationships.id, existing.id))
    .get()!;

  const charRows = listProjectCharacterRows(ctx, input.projectId);
  const byId = new Map(charRows.map((c) => [c.id, c]));
  const src = byId.get(updated.sourceCharacterId);
  const tgt = byId.get(updated.targetCharacterId);

  return {
    id: updated.id,
    projectId: updated.projectId,
    sourceCharacterId: updated.sourceCharacterId,
    targetCharacterId: updated.targetCharacterId,
    relationshipType: normalizeRelType(updated.relationshipType),
    customLabel: updated.customLabel,
    description: updated.description,
    isBidirectional: Boolean(updated.isBidirectional),
    sourceCharacter: {
      id: updated.sourceCharacterId,
      name: src?.name ?? "",
      role: src?.role ?? "",
    },
    targetCharacter: {
      id: updated.targetCharacterId,
      name: tgt?.name ?? "",
      role: tgt?.role ?? "",
    },
    updatedAt: updated.updatedAt,
  };
}

export function deleteRelationship(
  ctx: ActiveVaultContext,
  projectId: string,
  relationshipId: string
): { deleted: true } {
  assertOwnedProject(ctx, projectId);
  ctx.db
    .delete(characterRelationships)
    .where(
      and(
        eq(characterRelationships.id, relationshipId),
        eq(characterRelationships.projectId, projectId),
        ne(characterRelationships.id, "")
      )
    )
    .run();
  return { deleted: true };
}
