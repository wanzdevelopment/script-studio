import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createOrLinkCharacter } from "@main/services/character.service";
import { createContinuityEntry } from "@main/services/continuity.service";
import {
  commitImportFile,
  exportToFile,
  previewImportFile,
} from "@main/services/io.service";
import { createProject } from "@main/services/project.service";
import {
  getScreenplayWorkspace,
  saveScreenplayContent,
} from "@main/services/screenplay.service";
import { updateStoryBible } from "@main/services/story.service";
import { VaultService } from "@main/services/vault.service";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-phase8-test",
    getAppPath: () => process.cwd(),
  },
  BrowserWindow: {
    getFocusedWindow: () => null,
    getAllWindows: () => [],
  },
  dialog: {
    showSaveDialog: vi.fn(),
    showOpenDialog: vi.fn(),
  },
}));

describe("Phase 8 Integration: Import / Export PDF, FDX, Fountain, DOCX, TXT & ZIP Archive", () => {
  const tempDirs: string[] = [];
  const activeServices: VaultService[] = [];

  function openTempVault(): { service: VaultService; outDir: string } {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-phase8-"));
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-phase8-out-"));
    tempDirs.push(dir, outDir);
    const service = new VaultService();
    activeServices.push(service);
    service.openVault(dir, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });
    return { service, outDir };
  }

  afterEach(() => {
    while (activeServices.length > 0) {
      activeServices.pop()!.closeVault();
    }
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it("exports Screenplay, Story Bible, Characters & Full Project ZIP with valid formats", async () => {
    const { service, outDir } = openTempVault();
    const ctx = service.requireActiveContext();

    const project = createProject(ctx, {
      title: "Bến Sông Quê",
      projectType: "feature_film",
      scriptFormat: "vietnamese_custom",
      logline: "Một hành trình trở về vùng sông nước miền Tây.",
    });
    const screenplayId = project.screenplays[0].id;
    const ws = getScreenplayWorkspace(ctx, screenplayId);

    saveScreenplayContent(ctx, {
      screenplayId,
      elements: [
        {
          id: ws.elements[0].id,
          type: "scene_heading",
          content: "NGOẠI. BẾN ĐÒ - SÁNG SỚM",
          sceneId: ws.scenes[0].id,
        },
        {
          id: "act-1",
          type: "action",
          content: "Sương mù phủ kín mặt sông Tiền.",
        },
        {
          id: "c-l",
          type: "character",
          content: "MINH",
          dualDialogueGroupId: "dg-io",
          dualDialogueSide: "left",
        },
        {
          id: "d-l",
          type: "dialogue",
          content: "Đò sắp sang bến rồi!",
          dualDialogueGroupId: "dg-io",
          dualDialogueSide: "left",
        },
        {
          id: "c-r",
          type: "character",
          content: "MAI",
          dualDialogueGroupId: "dg-io",
          dualDialogueSide: "right",
        },
        {
          id: "d-r",
          type: "dialogue",
          content: "Chờ em xuống xuồng với!",
          dualDialogueGroupId: "dg-io",
          dualDialogueSide: "right",
        },
      ],
    });

    updateStoryBible(ctx, {
      projectId: project.id,
      worldOverview: "Miền Tây sông nước thập niên 1980",
      mainTheme: "Gia đình & Tha thứ",
    });

    createOrLinkCharacter(ctx, {
      projectId: project.id,
      name: "MINH",
      role: "protagonist",
    });

    createContinuityEntry(ctx, {
      projectId: project.id,
      title: "Chiếc nón lá cũ của Mai",
      category: "prop",
      severity: "medium",
    });

    // Screenplay exports
    const pdfPath = path.join(outDir, "screenplay.pdf");
    const pdfRes = await exportToFile(ctx, {
      projectId: project.id,
      screenplayId,
      scope: "screenplay",
      format: "pdf",
      targetPath: pdfPath,
    });
    expect(pdfRes.canceled).toBe(false);
    expect(pdfRes.pageCount).toBeGreaterThanOrEqual(1);
    expect(fs.readFileSync(pdfPath).subarray(0, 5).toString("ascii")).toBe(
      "%PDF-"
    );

    const fdxPath = path.join(outDir, "screenplay.fdx");
    await exportToFile(ctx, {
      projectId: project.id,
      screenplayId,
      scope: "screenplay",
      format: "fdx",
      targetPath: fdxPath,
    });
    expect(fs.readFileSync(fdxPath, "utf-8")).toContain("<DualDialogue>");

    const fountainPath = path.join(outDir, "screenplay.fountain");
    await exportToFile(ctx, {
      projectId: project.id,
      screenplayId,
      scope: "screenplay",
      format: "fountain",
      targetPath: fountainPath,
    });
    expect(fs.readFileSync(fountainPath, "utf-8")).toContain("MAI ^");

    const docxPath = path.join(outDir, "screenplay.docx");
    await exportToFile(ctx, {
      projectId: project.id,
      screenplayId,
      scope: "screenplay",
      format: "docx",
      targetPath: docxPath,
    });
    expect(fs.readFileSync(docxPath).subarray(0, 2).toString("ascii")).toBe(
      "PK"
    );

    // Story Bible + Characters PDF exports
    const sbPdf = path.join(outDir, "story-bible.pdf");
    await exportToFile(ctx, {
      projectId: project.id,
      scope: "story_bible",
      format: "pdf",
      targetPath: sbPdf,
    });
    expect(fs.existsSync(sbPdf)).toBe(true);

    const charsDocx = path.join(outDir, "characters.docx");
    await exportToFile(ctx, {
      projectId: project.id,
      scope: "characters",
      format: "docx",
      targetPath: charsDocx,
    });
    expect(fs.existsSync(charsDocx)).toBe(true);

    // Full Project Archive ZIP
    const zipPath = path.join(outDir, "project.zip");
    await exportToFile(ctx, {
      projectId: project.id,
      scope: "project",
      format: "zip",
      targetPath: zipPath,
    });
    const loadedZip = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const names = Object.keys(loadedZip.files);
    expect(names.some((n) => n.endsWith("manifest.json"))).toBe(true);
    expect(names.some((n) => n.endsWith("story-bible.pdf"))).toBe(true);
    expect(names.some((n) => n.endsWith("continuity.json"))).toBe(true);
    expect(names.some((n) => n.endsWith(".fdx"))).toBe(true);
    expect(names.some((n) => n.endsWith(".fountain"))).toBe(true);
  });

  it("previews & imports Fountain/FDX into new screenplay and safely backs up on replace", async () => {
    const { service, outDir } = openTempVault();
    const ctx = service.requireActiveContext();

    const project = createProject(ctx, {
      title: "Import Target",
      projectType: "short_film",
      scriptFormat: "international",
    });
    const origScreenplayId = project.screenplays[0].id;

    // Write a Fountain file with Dual Dialogue
    const fountainFile = path.join(outDir, "sample.fountain");
    fs.writeFileSync(
      fountainFile,
      [
        "Title: Imported Draft",
        "",
        "INT. LIBRARY - NIGHT",
        "",
        "Rain beats against the tall glass windows.",
        "",
        "ALICE",
        "Did you lock the vault?",
        "",
        "BOB ^",
        "Check the lower drawer!",
        "",
        "CUT TO:",
      ].join("\n"),
      "utf-8"
    );

    const preview = await previewImportFile(fountainFile);
    expect(preview.detectedFormat).toBe("fountain");
    expect(preview.sceneCount).toBe(1);
    expect(preview.dualDialogueGroupCount).toBe(1);

    const importedNew = await commitImportFile(ctx, {
      projectId: project.id,
      filePath: fountainFile,
      mode: "new_screenplay",
      newScreenplayTitle: "Library Script",
    });
    expect(importedNew.screenplayId).not.toBe(origScreenplayId);
    expect(importedNew.title).toBe("Library Script");

    const newWs = getScreenplayWorkspace(ctx, importedNew.screenplayId);
    expect(
      newWs.elements.some(
        (e) => Boolean(e.dualDialogueGroupId) && e.dualDialogueSide === "left"
      )
    ).toBe(true);
    expect(
      newWs.elements.some(
        (e) => Boolean(e.dualDialogueGroupId) && e.dualDialogueSide === "right"
      )
    ).toBe(true);

    // Export to FDX and re-import via replace_screenplay on origScreenplayId
    const fdxFile = path.join(outDir, "reimport.fdx");
    await exportToFile(ctx, {
      projectId: project.id,
      screenplayId: importedNew.screenplayId,
      scope: "screenplay",
      format: "fdx",
      targetPath: fdxFile,
    });

    await commitImportFile(ctx, {
      projectId: project.id,
      filePath: fdxFile,
      mode: "replace_screenplay",
      targetScreenplayId: origScreenplayId,
    });

    const origWs = getScreenplayWorkspace(ctx, origScreenplayId);
    expect(origWs.scenes[0].heading).toBe("INT. LIBRARY - NIGHT");
    expect(
      origWs.versions.some((v) => v.label.includes("Auto-backup before import"))
    ).toBe(true);
  });
});
