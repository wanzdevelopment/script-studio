import { and, asc, eq, isNull } from "drizzle-orm";
import JSZip from "jszip";
import { BRAND_CONFIG } from "@shared/config/brand";
import { safeJsonParse } from "@shared/domain/enums";
import {
  CharacterDevelopmentProfileSchema,
  CharacterPhysicalProfileSchema,
  CharacterPsychologicalProfileSchema,
  type StoryBibleCustomSection,
} from "@shared/domain/story-templates";
import {
  continuityEntries,
  documents,
  projects,
  projectSettings,
  scenes,
  screenplays,
  scriptElements,
  storyBibles,
  storyElements,
} from "@main/database/schema";
import { listProjectCharacterRows } from "@main/services/character.service";
import {
  normalizeDualSide,
  normalizeElementType,
  normalizeRevisionColor,
  resolveScreenplaySettings,
} from "@main/services/screenplay.service";
import type { ActiveVaultContext } from "@main/services/vault.service";
import { exportSectionsToDocx, exportScreenplayToDocx } from "./docx";
import { exportScreenplayToFdx } from "./fdx";
import { exportScreenplayToFountain } from "./fountain";
import { exportScreenplayToPdf, exportSectionsToPdf } from "./pdf";
import {
  exportScreenplayToTxt,
  exportSectionsToTxt,
  type ExportTextSection,
} from "./txt";

function sanitizeFileName(raw: string): string {
  const safe = raw
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return safe || "untitled";
}

export function buildStoryBibleExportSections(
  ctx: ActiveVaultContext,
  projectId: string
): { title: string; sections: ExportTextSection[] } {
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

  const sb = ctx.db
    .select()
    .from(storyBibles)
    .where(eq(storyBibles.projectId, proj.id))
    .get();

  const elements = ctx.db
    .select()
    .from(storyElements)
    .where(
      and(eq(storyElements.projectId, proj.id), isNull(storyElements.deletedAt))
    )
    .orderBy(asc(storyElements.sortOrder), asc(storyElements.createdAt))
    .all();

  const sections: ExportTextSection[] = [];
  if (proj.logline) {
    sections.push({ heading: "Logline", body: proj.logline });
  }
  if (sb) {
    const pairs: Array<[string, string]> = [
      ["World Overview", sb.worldOverview],
      ["Spatial Setting", sb.spatialSetting],
      ["Temporal Setting", sb.temporalSetting],
      ["History", sb.history],
      ["World Rules", sb.worldRules],
      ["Culture", sb.culture],
      ["Society", sb.society],
      ["Politics", sb.politics],
      ["Science & Technology", sb.scienceTech],
      ["Special Laws", sb.specialLaws],
      ["Main Theme", sb.mainTheme],
      ["Sub-themes", sb.subThemes],
      ["Message", sb.message],
      ["Ideological Conflict", sb.ideologicalConflict],
      ["Story Rules", sb.storyRules],
      ["Power Limits", sb.powerLimits],
      ["Supernatural Laws", sb.supernaturalLaws],
      ["Special Conditions", sb.specialConditions],
      ["Non-negotiable Canon", sb.nonNegotiableCanon],
    ];
    for (const [heading, body] of pairs) {
      if (body.trim()) sections.push({ heading, body });
    }
    const custom = safeJsonParse<StoryBibleCustomSection[]>(
      sb.customSectionsJson,
      []
    );
    for (const cs of custom) {
      if (cs.title.trim() || cs.content.trim()) {
        sections.push({
          heading: cs.title || "Custom Section",
          body: cs.content,
        });
      }
    }
  }

  for (const el of elements) {
    sections.push({
      heading: `[${el.category.toUpperCase()}] ${el.title}`,
      body: [el.summary, el.content].filter(Boolean).join("\n\n"),
    });
  }

  return { title: `${proj.title} — Story Bible`, sections };
}

export function buildCharactersExportSections(
  ctx: ActiveVaultContext,
  projectId: string
): { title: string; sections: ExportTextSection[] } {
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

  const chars = listProjectCharacterRows(ctx, proj.id);
  const sections: ExportTextSection[] = chars.map((c) => {
    const phys = CharacterPhysicalProfileSchema.parse(
      safeJsonParse(c.physicalProfileJson, {})
    );
    const psych = CharacterPsychologicalProfileSchema.parse(
      safeJsonParse(c.psychologicalProfileJson, {})
    );
    const dev = CharacterDevelopmentProfileSchema.parse(
      safeJsonParse(c.developmentProfileJson, {})
    );

    const lines = [
      `Role: ${c.role}`,
      c.nickname ? `Nickname: ${c.nickname}` : "",
      c.age ? `Age: ${c.age}` : "",
      c.gender ? `Gender: ${c.gender}` : "",
      c.occupation ? `Occupation: ${c.occupation}` : "",
      phys.appearance ? `Appearance: ${phys.appearance}` : "",
      psych.personality ? `Personality: ${psych.personality}` : "",
      psych.desires ? `Desires: ${psych.desires}` : "",
      psych.needs ? `Needs: ${psych.needs}` : "",
      psych.internalConflict
        ? `Internal Conflict: ${psych.internalConflict}`
        : "",
      dev.backstory ? `Backstory: ${dev.backstory}` : "",
      dev.motivation ? `Motivation: ${dev.motivation}` : "",
      dev.characterArc ? `Character Arc: ${dev.characterArc}` : "",
    ].filter(Boolean);

    return {
      heading: c.name,
      body: lines.join("\n"),
    };
  });

  return { title: `${proj.title} — Character Profiles`, sections };
}

export function buildDocumentsExportSections(
  ctx: ActiveVaultContext,
  projectId: string,
  documentId?: string
): { title: string; sections: ExportTextSection[] } {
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

  const docs = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, ctx.workspaceId),
        eq(documents.projectId, proj.id),
        isNull(documents.deletedAt)
      )
    )
    .orderBy(asc(documents.title))
    .all()
    .filter((d) => (!documentId ? true : d.id === documentId));

  const sections: ExportTextSection[] = docs.map((d) => ({
    heading: `[${d.docType.toUpperCase()}] ${d.title}`,
    body: d.content || "",
  }));

  return {
    title: `${proj.title} — Documents`,
    sections,
  };
}

export async function exportProjectArchiveToZip(
  ctx: ActiveVaultContext,
  projectId: string
): Promise<Buffer> {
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

  const zip = new JSZip();
  const root = zip.folder(sanitizeFileName(proj.title))!;

  const sbExport = buildStoryBibleExportSections(ctx, proj.id);
  root.file(
    "story-bible.txt",
    exportSectionsToTxt({ title: sbExport.title, sections: sbExport.sections })
  );
  root.file(
    "story-bible.docx",
    await exportSectionsToDocx({
      title: sbExport.title,
      sections: sbExport.sections,
    })
  );
  root.file(
    "story-bible.pdf",
    await exportSectionsToPdf({
      title: sbExport.title,
      sections: sbExport.sections,
    })
  );

  const charsExport = buildCharactersExportSections(ctx, proj.id);
  root.file(
    "characters.txt",
    exportSectionsToTxt({
      title: charsExport.title,
      sections: charsExport.sections,
    })
  );

  const continuityRows = ctx.db
    .select()
    .from(continuityEntries)
    .where(
      and(
        eq(continuityEntries.projectId, proj.id),
        isNull(continuityEntries.deletedAt)
      )
    )
    .all();
  root.file("continuity.json", JSON.stringify(continuityRows, null, 2));

  const docsFolder = root.folder("documents")!;
  const docsRows = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, ctx.workspaceId),
        eq(documents.projectId, proj.id),
        isNull(documents.deletedAt)
      )
    )
    .all();
  for (const doc of docsRows) {
    docsFolder.file(
      `${sanitizeFileName(doc.title)}.txt`,
      `${doc.title}\n\n${doc.content}`
    );
  }

  const settingsRow = ctx.db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, proj.id))
    .get();

  const spRows = ctx.db
    .select()
    .from(screenplays)
    .where(
      and(eq(screenplays.projectId, proj.id), isNull(screenplays.deletedAt))
    )
    .all();

  const scriptsFolder = root.folder("screenplays")!;
  for (const sp of spRows) {
    const resolvedSettings = resolveScreenplaySettings(
      sp.formatStandard || proj.scriptFormat,
      settingsRow
    );
    const spScenes = ctx.db
      .select()
      .from(scenes)
      .where(and(eq(scenes.screenplayId, sp.id), isNull(scenes.deletedAt)))
      .orderBy(asc(scenes.sortOrder))
      .all();
    const sceneNumberMap: Record<string, string> = {};
    for (const sc of spScenes) sceneNumberMap[sc.id] = sc.sceneNumber;

    const elRows = ctx.db
      .select()
      .from(scriptElements)
      .where(eq(scriptElements.screenplayId, sp.id))
      .orderBy(asc(scriptElements.sortOrder))
      .all();
    const clientElements = elRows.map((e) => ({
      id: e.id,
      type: normalizeElementType(e.type),
      content: e.content,
      sortOrder: e.sortOrder,
      sceneId: e.sceneId,
      dualDialogueGroupId: e.dualDialogueGroupId ?? null,
      dualDialogueSide: normalizeDualSide(e.dualDialogueSide),
      revisionColor: normalizeRevisionColor(e.revisionColor),
      revisionMarked: Boolean(e.revisionMarked),
    }));

    const base = sanitizeFileName(sp.title);
    scriptsFolder.file(
      `${base}.fountain`,
      exportScreenplayToFountain({
        title: sp.title,
        elements: clientElements,
      })
    );
    scriptsFolder.file(
      `${base}.fdx`,
      exportScreenplayToFdx({ title: sp.title, elements: clientElements })
    );
    scriptsFolder.file(
      `${base}.txt`,
      exportScreenplayToTxt({
        title: sp.title,
        elements: clientElements,
        settings: resolvedSettings,
      })
    );
    scriptsFolder.file(
      `${base}.docx`,
      await exportScreenplayToDocx({
        title: sp.title,
        elements: clientElements,
        settings: resolvedSettings,
      })
    );
    const pdfRes = await exportScreenplayToPdf({
      title: sp.title,
      elements: clientElements,
      settings: resolvedSettings,
      sceneNumberBySceneId: sceneNumberMap,
      includeTitlePage: true,
    });
    scriptsFolder.file(`${base}.pdf`, pdfRes.buffer);
  }

  root.file(
    "manifest.json",
    JSON.stringify(
      {
        app: BRAND_CONFIG.productName,
        version: BRAND_CONFIG.version,
        exportedAt: new Date().toISOString(),
        projectId: proj.id,
        title: proj.title,
        projectType: proj.projectType,
        scriptFormat: proj.scriptFormat,
        screenplayCount: spRows.length,
        documentCount: docsRows.length,
        continuityCount: continuityRows.length,
      },
      null,
      2
    )
  );

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
