import { prisma } from "@/lib/db";

export async function syncEntityTags(
  workspaceId: string,
  entityType: string,
  entityId: string,
  rawTags: string[]
): Promise<string[]> {
  const cleanNames = Array.from(
    new Set(rawTags.map((t) => t.trim()).filter((t) => t.length > 0 && t.length <= 50))
  );

  await prisma.$transaction(async (tx) => {
    await tx.tagRelation.deleteMany({
      where: { entityType, entityId },
    });

    for (const name of cleanNames) {
      const tag = await tx.tag.upsert({
        where: {
          workspaceId_name: { workspaceId, name },
        },
        update: {},
        create: { workspaceId, name },
      });

      await tx.tagRelation.create({
        data: {
          tagId: tag.id,
          entityType,
          entityId,
        },
      });
    }
  });

  return cleanNames;
}

export async function loadEntityTagsMap(
  workspaceId: string,
  entityType: string,
  entityIds: string[]
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (entityIds.length === 0) return map;

  const rels = await prisma.tagRelation.findMany({
    where: {
      entityType,
      entityId: { in: entityIds },
      tag: { workspaceId },
    },
    include: {
      tag: { select: { name: true } },
    },
  });

  for (const r of rels) {
    if (!map.has(r.entityId)) map.set(r.entityId, []);
    map.get(r.entityId)!.push(r.tag.name);
  }
  return map;
}
