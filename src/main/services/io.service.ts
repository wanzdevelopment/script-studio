import fs from "node:fs";
import path from "node:path";
import { createId } from "@paralleldrive/cuid2";
import { and, asc, eq, isNull } from "drizzle-orm";
import { BrowserWindow, dialog } from "electron";
import type {
  CommitImportFileInput,
  CommitImportResultDto,
  ExportFormat,
  ExportToFileInput,
  ExportToFileResultDto,
  ImportDetectedFormat,
  ImportPreviewDto,
  SelectImportFileResponseDto,
} from "@shared/contracts/io.contract";
import {
  parsePastedTextToElements,
  type ClientScriptElement,
  type ParsedElementDraft,
} from "@shared/domain/screenplay";
import {
  projects,
  projectSettings,
  scenes,
  screenplays,
  scriptElements,
} from "@main/database/schema";
import { parseDocxToElements, exportScreenplayToDocx, exportSectionsToDocx } from "@main/io/docx";
import { exportScreenplayToFdx, parseFdxToElements } from "@main/io/fdx";
import { exportScreenplayToFountain, parseFountainToElements } from "@main/io/fountain";
import {
  exportScreenplayToPdf,
  exportSectionsToPdf,
  extractPdfTextToElements,
} from "@main/io/pdf";
import {
  buildCharactersExportSections,
  buildDocumentsExportSections,
  buildStoryBibleExportSections,
  exportProjectArchiveToZip,
} from "@main/io/project-archive";
import { exportScreenplayToTxt, exportSectionsToTxt } from "@main/io/txt";
import {
  createScreenplay,
  createScreenplayVersion,
  normalizeDualSide,
  normalizeElementType,
  normalizeRevisionColor,
  resolveScreenplaySettings,
  saveScreenplayContent,
} from "@main/services/screenplay.service";
import type { ActiveVaultContext } from "@main/services/vault.service";

const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

function sanitizeFileName(raw: string): string {
  const safe = raw
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return safe || "script-studio-export";
}

function getFormatFilter(format: ExportFormat): Electron.FileFilter {
  switch (format) {
    case "pdf":
      return { name: "PDF Document", extensions: ["pdf"] };
    case "fdx":
      return { name: "Final Draft XML", extensions: ["fdx"] };
    case "fountain":
      return { name: "Fountain Screenplay", extensions: ["fountain"] };
    case "docx":
      return { name: "Word Document", extensions: ["docx"] };
    case "txt":
      return { name: "Plain Text", extensions: ["txt"] };
    case "zip":
      return { name: "ZIP Archive", extensions: ["zip"] };
  }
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
  if (!proj) throw new Error("Project not found");
  return proj;
}

function writeBufferAtomically(filePath: string, data: Buffer): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, "w");
  try {
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, filePath);
}

export async function exportToFile(
  ctx: ActiveVaultContext,
  input: ExportToFileInput
): Promise<ExportToFileResultDto> {
  const proj = assertOwnedProject(ctx, input.projectId);
  let outputBuffer: Buffer;
  let defaultTitle = proj.title;
  let pageCount: number | undefined;

  if (input.scope === "project") {
    if (input.format !== "zip") {
      throw new Error("Project archive export requires zip format");
    }
    outputBuffer = await exportProjectArchiveToZip(ctx, proj.id);
    defaultTitle = `${proj.title}-archive`;
  } else if (input.scope === "screenplay") {
    if (!input.screenplayId) {
      throw new Error("screenplayId is required for screenplay export");
    }
    const sp = ctx.db
      .select()
      .from(screenplays)
      .where(
        and(
          eq(screenplays.id, input.screenplayId),
          eq(screenplays.projectId, proj.id),
          isNull(screenplays.deletedAt)
        )
      )
      .get();
    if (!sp) throw new Error("Screenplay not found");

    defaultTitle = sp.title;
    const settingsRow = ctx.db
      .select()
      .from(projectSettings)
      .where(eq(projectSettings.projectId, proj.id))
      .get();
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
    const sceneNumberBySceneId: Record<string, string> = {};
    for (const sc of spScenes) sceneNumberBySceneId[sc.id] = sc.sceneNumber;

    const elRows = ctx.db
      .select()
      .from(scriptElements)
      .where(eq(scriptElements.screenplayId, sp.id))
      .orderBy(asc(scriptElements.sortOrder))
      .all();

    const elements: ClientScriptElement[] = elRows.map((e) => ({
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

    switch (input.format) {
      case "pdf": {
        const res = await exportScreenplayToPdf({
          title: sp.title,
          elements,
          settings: resolvedSettings,
          sceneNumberBySceneId,
          includeTitlePage: input.includeTitlePage ?? true,
        });
        outputBuffer = res.buffer;
        pageCount = res.pageCount;
        break;
      }
      case "fdx": {
        outputBuffer = Buffer.from(
          exportScreenplayToFdx({ title: sp.title, elements }),
          "utf-8"
        );
        break;
      }
      case "fountain": {
        outputBuffer = Buffer.from(
          exportScreenplayToFountain({ title: sp.title, elements }),
          "utf-8"
        );
        break;
      }
      case "docx": {
        outputBuffer = await exportScreenplayToDocx({
          title: sp.title,
          elements,
          settings: resolvedSettings,
        });
        break;
      }
      case "txt": {
        outputBuffer = Buffer.from(
          exportScreenplayToTxt({
            title: sp.title,
            elements,
            settings: resolvedSettings,
          }),
          "utf-8"
        );
        break;
      }
      default:
        throw new Error(`Unsupported format for screenplay: ${input.format}`);
    }
  } else {
    const bundle =
      input.scope === "story_bible"
        ? buildStoryBibleExportSections(ctx, proj.id)
        : input.scope === "characters"
          ? buildCharactersExportSections(ctx, proj.id)
          : buildDocumentsExportSections(ctx, proj.id, input.documentId);
    defaultTitle = bundle.title;

    switch (input.format) {
      case "pdf":
        outputBuffer = await exportSectionsToPdf(bundle);
        break;
      case "docx":
        outputBuffer = await exportSectionsToDocx(bundle);
        break;
      case "txt":
        outputBuffer = Buffer.from(exportSectionsToTxt(bundle), "utf-8");
        break;
      default:
        throw new Error(
          `Unsupported format for ${input.scope}: ${input.format}`
        );
    }
  }

  let destinationPath = input.targetPath?.trim() || "";
  if (!destinationPath) {
    const parentWin =
      BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    const defaultFileName = `${sanitizeFileName(defaultTitle)}.${input.format}`;
    const defaultDir = ctx.paths.exportsDir;
    fs.mkdirSync(defaultDir, { recursive: true });

    const dialogOptions: Electron.SaveDialogOptions = {
      title: `Export ${input.format.toUpperCase()}`,
      defaultPath: path.join(defaultDir, defaultFileName),
      filters: [getFormatFilter(input.format)],
    };
    const saveRes = parentWin
      ? await dialog.showSaveDialog(parentWin, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions);

    if (saveRes.canceled || !saveRes.filePath) {
      return { canceled: true, savedPath: null, byteSize: 0 };
    }
    destinationPath = saveRes.filePath;
  }

  writeBufferAtomically(destinationPath, outputBuffer);
  return {
    canceled: false,
    savedPath: destinationPath,
    byteSize: outputBuffer.byteLength,
    ...(pageCount !== undefined ? { pageCount } : {}),
  };
}

export async function selectImportFile(): Promise<SelectImportFileResponseDto> {
  const parentWin =
    BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  const dialogOptions: Electron.OpenDialogOptions = {
    properties: ["openFile"],
    filters: [
      {
        name: "Screenplay Files",
        extensions: ["fountain", "fdx", "docx", "pdf", "txt"],
      },
    ],
  };

  const res = parentWin
    ? await dialog.showOpenDialog(parentWin, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions);

  if (res.canceled || res.filePaths.length === 0) {
    return { canceled: true, filePath: null, fileName: null };
  }
  const filePath = res.filePaths[0];
  return {
    canceled: false,
    filePath,
    fileName: path.basename(filePath),
  };
}

function detectFormatFromExtension(filePath: string): ImportDetectedFormat {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".fdx") return "fdx";
  if (ext === ".fountain") return "fountain";
  if (ext === ".docx") return "docx";
  if (ext === ".pdf") return "pdf";
  return "txt";
}

async function parseImportFileInternal(filePath: string): Promise<{
  fileName: string;
  detectedFormat: ImportDetectedFormat;
  elements: ParsedElementDraft[];
  warning: string | null;
}> {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error("Import file not found");
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) {
    throw new Error("Import target is not a file");
  }
  if (stat.size > MAX_IMPORT_BYTES) {
    throw new Error("Import file exceeds 25 MB limit");
  }

  const detectedFormat = detectFormatFromExtension(resolved);
  const fileName = path.basename(resolved);
  const buffer = fs.readFileSync(resolved);

  let elements: ParsedElementDraft[];
  let warning: string | null = null;

  switch (detectedFormat) {
    case "fdx":
      elements = parseFdxToElements(buffer.toString("utf-8"));
      break;
    case "fountain":
      elements = parseFountainToElements(buffer.toString("utf-8"));
      break;
    case "docx":
      elements = await parseDocxToElements(buffer);
      break;
    case "pdf": {
      const extracted = await extractPdfTextToElements(buffer);
      elements = extracted.elements;
      warning = extracted.warning;
      break;
    }
    case "txt":
    default:
      elements = parsePastedTextToElements(buffer.toString("utf-8"));
      break;
  }

  return { fileName, detectedFormat, elements, warning };
}

export async function previewImportFile(
  filePath: string
): Promise<ImportPreviewDto> {
  const parsed = await parseImportFileInternal(filePath);
  const dualGroups = new Set<number>();
  let sceneCount = 0;
  let wordCount = 0;

  for (const el of parsed.elements) {
    if (el.type === "scene_heading") sceneCount += 1;
    const t = el.content.trim();
    if (t) wordCount += t.split(/\s+/).length;
    if (el.dualDialogueGroup) dualGroups.add(el.dualDialogueGroup);
  }

  return {
    filePath: path.resolve(filePath),
    fileName: parsed.fileName,
    detectedFormat: parsed.detectedFormat,
    elementCount: parsed.elements.length,
    sceneCount,
    wordCount,
    dualDialogueGroupCount: dualGroups.size,
    warning: parsed.warning,
    sampleElements: parsed.elements.slice(0, 25).map((e) => ({
      type: e.type,
      content: e.content,
      ...(e.dualDialogueSide ? { dualDialogueSide: e.dualDialogueSide } : {}),
    })),
  };
}

export async function commitImportFile(
  ctx: ActiveVaultContext,
  input: CommitImportFileInput
): Promise<CommitImportResultDto> {
  const proj = assertOwnedProject(ctx, input.projectId);
  const parsed = await parseImportFileInternal(input.filePath);
  if (parsed.elements.length === 0) {
    throw new Error("No script elements could be parsed from file");
  }

  const groupIdBySeq = new Map<number, string>();
  const scriptElementInputs = parsed.elements.map((draft) => {
    let dualDialogueGroupId: string | null = null;
    if (draft.dualDialogueGroup !== undefined) {
      if (!groupIdBySeq.has(draft.dualDialogueGroup)) {
        groupIdBySeq.set(draft.dualDialogueGroup, createId());
      }
      dualDialogueGroupId = groupIdBySeq.get(draft.dualDialogueGroup)!;
    }
    return {
      id: createId(),
      type: draft.type,
      content: draft.content,
      dualDialogueGroupId,
      dualDialogueSide: draft.dualDialogueSide ?? null,
    };
  });

  let targetScreenplayId: string;
  const fallbackTitle = parsed.fileName.replace(/\.[^.]+$/, "").trim() || "Imported Screenplay";

  if (input.mode === "replace_screenplay") {
    if (!input.targetScreenplayId) {
      throw new Error("targetScreenplayId is required for replace_screenplay mode");
    }
    const existing = ctx.db
      .select()
      .from(screenplays)
      .where(
        and(
          eq(screenplays.id, input.targetScreenplayId),
          eq(screenplays.projectId, proj.id),
          isNull(screenplays.deletedAt)
        )
      )
      .get();
    if (!existing) {
      throw new Error("Target screenplay not found");
    }

    // Create automatic non-destructive safety snapshot before replacing
    createScreenplayVersion(ctx, {
      screenplayId: existing.id,
      label: `Auto-backup before import: ${parsed.fileName}`,
      revisionColor: "white",
      notes: "Created automatically prior to screenplay import.",
      markAsCurrent: false,
    });
    targetScreenplayId = existing.id;
  } else {
    const created = createScreenplay(ctx, {
      projectId: proj.id,
      title: input.newScreenplayTitle?.trim() || fallbackTitle,
    });
    targetScreenplayId = created.screenplay.id;
  }

  const saveRes = saveScreenplayContent(ctx, {
    screenplayId: targetScreenplayId,
    elements: scriptElementInputs,
    forceOverwrite: true,
  });

  if (saveRes.conflict) {
    throw new Error("Unexpected save conflict during import");
  }

  const ws = saveRes.workspace;
  return {
    screenplayId: ws.screenplay.id,
    title: ws.screenplay.title,
    elementCount: ws.elements.length,
    sceneCount: ws.screenplay.sceneCount,
    pageCount: ws.screenplay.pageCount,
  };
}
