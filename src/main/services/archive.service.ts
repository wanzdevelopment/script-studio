import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { ArchiveOverviewDto } from "@shared/contracts/document.contract";
import { documents, projects } from "@main/database/schema";
import type { ActiveVaultContext } from "@main/services/vault.service";

export function getArchiveOverview(ctx: ActiveVaultContext): ArchiveOverviewDto {
  const allProjects = ctx.db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, ctx.workspaceId))
    .all();
  const projectMap = new Map(allProjects.map((p) => [p.id, p.title]));

  const archivedProjects = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, ctx.workspaceId),
        isNull(projects.deletedAt),
        eq(projects.isArchived, true)
      )
    )
    .orderBy(desc(projects.archivedAt))
    .all();

  const trashedProjects = ctx.db
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, ctx.workspaceId),
        isNotNull(projects.deletedAt)
      )
    )
    .orderBy(desc(projects.deletedAt))
    .all();

  const archivedDocuments = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, ctx.workspaceId),
        isNull(documents.deletedAt),
        eq(documents.isArchived, true)
      )
    )
    .orderBy(desc(documents.archivedAt))
    .all();

  const trashedDocuments = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, ctx.workspaceId),
        isNotNull(documents.deletedAt)
      )
    )
    .orderBy(desc(documents.deletedAt))
    .all();

  return {
    archivedProjects: archivedProjects.map((p) => ({
      id: p.id,
      title: p.title,
      projectType: p.projectType,
      status: p.status,
      archivedAt: p.archivedAt,
      updatedAt: p.updatedAt,
    })),
    trashedProjects: trashedProjects.map((p) => ({
      id: p.id,
      title: p.title,
      projectType: p.projectType,
      status: p.status,
      deletedAt: p.deletedAt,
      updatedAt: p.updatedAt,
    })),
    archivedDocuments: archivedDocuments.map((d) => ({
      id: d.id,
      title: d.title,
      docType: d.docType,
      project: d.projectId
        ? { id: d.projectId, title: projectMap.get(d.projectId) ?? "" }
        : null,
      archivedAt: d.archivedAt,
      updatedAt: d.updatedAt,
    })),
    trashedDocuments: trashedDocuments.map((d) => ({
      id: d.id,
      title: d.title,
      docType: d.docType,
      project: d.projectId
        ? { id: d.projectId, title: projectMap.get(d.projectId) ?? "" }
        : null,
      deletedAt: d.deletedAt,
      updatedAt: d.updatedAt,
    })),
  };
}
