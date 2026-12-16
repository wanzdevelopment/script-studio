import { NextResponse } from "next/server";
import { BRAND_CONFIG } from "@/config/brand";
import { handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const { user, workspace } = await requireAuth();

    const [projects, documents, ideas, characters, notes, tags] =
      await Promise.all([
        prisma.project.findMany({
          where: { workspaceId: workspace.id },
          include: {
            settings: true,
            storyBible: true,
            storyElements: true,
            seasons: { include: { episodes: true } },
            screenplays: {
              include: {
                versions: true,
                scenes: true,
                elements: { orderBy: { sortOrder: "asc" } },
              },
            },
            structures: true,
            beats: true,
            timelineEvents: true,
            relationships: true,
          },
        }),
        prisma.document.findMany({
          where: { workspaceId: workspace.id },
          include: { versions: { orderBy: { versionNumber: "asc" } } },
        }),
        prisma.idea.findMany({ where: { workspaceId: workspace.id } }),
        prisma.character.findMany({ where: { workspaceId: workspace.id } }),
        prisma.note.findMany({ where: { workspaceId: workspace.id } }),
        prisma.tag.findMany({
          where: { workspaceId: workspace.id },
          include: { relations: true },
        }),
      ]);

    const backupPayload = {
      exportedAt: new Date().toISOString(),
      product: BRAND_CONFIG.productName,
      schemaVersion: BRAND_CONFIG.version,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        uiLanguage: user.uiLanguage,
        defaultWritingLanguage: user.defaultWritingLanguage,
        defaultScriptFormat: user.defaultScriptFormat,
        defaultPaperSize: user.defaultPaperSize,
        defaultFont: user.defaultFont,
        theme: user.theme,
        autosaveIntervalSec: user.autosaveIntervalSec,
      },
      workspace,
      projects,
      documents,
      ideas,
      characters,
      notes,
      tags,
    };

    const json = JSON.stringify(backupPayload, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(json, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="script-studio-backup-${dateStamp}.json"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
