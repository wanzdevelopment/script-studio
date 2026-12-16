import JSZip from "jszip";
import { prisma } from "@/lib/db";
import { normalizeElementType, resolveScreenplaySettings } from "@/lib/screenplay/server";
import { exportScreenplayToFdx } from "./fdx";
import { exportScreenplayToFountain } from "./fountain";
import {
  buildCharactersExportSections,
  buildStoryBibleExportSections,
} from "./story-export";
import { exportScreenplayToTxt, exportSectionsToTxt } from "./txt";

function safeSlug(name: string): string {
  return (
    name
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/\s+/g, "-")
      .slice(0, 60) || "item"
  );
}

export async function exportProjectArchiveZip(
  projectId: string,
  workspaceId: string,
  authorName?: string
): Promise<{ buffer: Buffer; fileName: string }> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, workspaceId, deletedAt: null },
    include: {
      settings: true,
      storyBible: true,
      storyElements: { where: { deletedAt: null } },
      characters: { where: { deletedAt: null } },
      projectChars: {
        where: { character: { deletedAt: null } },
        include: { character: true },
      },
      relationships: true,
      structures: true,
      beats: { orderBy: { sortOrder: "asc" } },
      timelineEvents: { orderBy: { chronologyOrder: "asc" } },
      seasons: {
        where: { deletedAt: null },
        include: { episodes: { where: { deletedAt: null } } },
      },
      screenplays: {
        where: { deletedAt: null },
        include: {
          versions: { orderBy: { versionNumber: "asc" } },
          scenes: { where: { deletedAt: null }, orderBy: { sortOrder: "asc" } },
          elements: { orderBy: { sortOrder: "asc" } },
        },
      },
      documents: {
        where: { deletedAt: null },
        include: { versions: { orderBy: { versionNumber: "asc" } } },
      },
      notes: { where: { deletedAt: null } },
    },
  });

  if (!project) {
    throw new Error("PROJECT_NOT_FOUND");
  }

  const zip = new JSZip();
  zip.file("project-backup.json", JSON.stringify(project, null, 2));

  const settings = resolveScreenplaySettings(
    project.scriptFormat,
    project.settings
  );

  for (const sp of project.screenplays) {
    const base = safeSlug(sp.title);
    const elements = sp.elements.map((el) => ({
      id: el.id,
      type: normalizeElementType(el.type),
      content: el.content,
      sortOrder: el.sortOrder,
      sceneId: el.sceneId,
    }));

    zip.file(
      `screenplays/${base}.fountain`,
      exportScreenplayToFountain({
        title: sp.title,
        author: authorName,
        elements,
      })
    );
    zip.file(
      `screenplays/${base}.fdx`,
      exportScreenplayToFdx({
        title: sp.title,
        elements,
      })
    );
    zip.file(
      `screenplays/${base}.txt`,
      exportScreenplayToTxt({
        title: sp.title,
        elements,
        settings,
      })
    );
  }

  const sbSections = await buildStoryBibleExportSections(project.id);
  zip.file("story-bible.txt", exportSectionsToTxt(sbSections));

  const charSections = await buildCharactersExportSections(
    project.id,
    workspaceId
  );
  zip.file("characters.txt", exportSectionsToTxt(charSections));

  for (const doc of project.documents) {
    zip.file(
      `documents/${safeSlug(doc.title)}.txt`,
      `${doc.title}\n\n${doc.content}`
    );
  }

  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  return {
    buffer,
    fileName: `${safeSlug(project.title)}-archive.zip`,
  };
}
