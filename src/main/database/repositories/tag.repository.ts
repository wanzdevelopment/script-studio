import { createId } from "@paralleldrive/cuid2";
import { and, asc, eq } from "drizzle-orm";
import type { VaultDb } from "@main/database/connection";
import { tagRelations, tags } from "@main/database/schema";

export type TagRow = typeof tags.$inferSelect;

export function listTagsByWorkspace(db: VaultDb, workspaceId: string): TagRow[] {
  return db
    .select()
    .from(tags)
    .where(eq(tags.workspaceId, workspaceId))
    .orderBy(asc(tags.name))
    .all();
}

export function findOrCreateTag(
  db: VaultDb,
  workspaceId: string,
  name: string,
  color = "#52525B"
): TagRow {
  const trimmed = name.trim();
  const existing = db
    .select()
    .from(tags)
    .where(and(eq(tags.workspaceId, workspaceId), eq(tags.name, trimmed)))
    .get();
  if (existing) return existing;

  const created: typeof tags.$inferInsert = {
    id: createId(),
    workspaceId,
    name: trimmed,
    color,
    createdAt: new Date().toISOString(),
  };
  db.insert(tags).values(created).run();
  return created as TagRow;
}

export function attachTagToEntity(
  db: VaultDb,
  tagId: string,
  entityType: string,
  entityId: string
): void {
  const existing = db
    .select()
    .from(tagRelations)
    .where(
      and(
        eq(tagRelations.tagId, tagId),
        eq(tagRelations.entityType, entityType),
        eq(tagRelations.entityId, entityId)
      )
    )
    .get();
  if (existing) return;

  db.insert(tagRelations)
    .values({
      id: createId(),
      tagId,
      entityType,
      entityId,
      createdAt: new Date().toISOString(),
    })
    .run();
}

export function detachTagFromEntity(
  db: VaultDb,
  tagId: string,
  entityType: string,
  entityId: string
): void {
  db.delete(tagRelations)
    .where(
      and(
        eq(tagRelations.tagId, tagId),
        eq(tagRelations.entityType, entityType),
        eq(tagRelations.entityId, entityId)
      )
    )
    .run();
}

export function listTagsForEntity(
  db: VaultDb,
  entityType: string,
  entityId: string
): TagRow[] {
  const rows = db
    .select({ tag: tags })
    .from(tagRelations)
    .innerJoin(tags, eq(tagRelations.tagId, tags.id))
    .where(
      and(
        eq(tagRelations.entityType, entityType),
        eq(tagRelations.entityId, entityId)
      )
    )
    .orderBy(asc(tags.name))
    .all();

  return rows.map((r) => r.tag);
}
