import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSafeAssetPath } from "@main/filesystem/asset-storage";
import { getArchiveOverview } from "@main/services/archive.service";
import {
  createDocument,
  deleteDocument,
  getDocumentDetail,
  listDocuments,
  restoreDocument,
  updateDocument,
  uploadAttachment,
} from "@main/services/document.service";
import {
  archiveProject,
  createProject,
  deleteProject,
  duplicateProject,
  getDashboardSummary,
  getProjectDetail,
  listProjects,
  restoreProject,
  updateProject,
} from "@main/services/project.service";
import { globalSearch } from "@main/services/search.service";
import { VaultService } from "@main/services/vault.service";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-phase4-test",
    getAppPath: () => process.cwd(),
  },
}));

describe("Phase 4 Integration: Projects, Documents, Archive & Global Search", () => {
  const tempDirs: string[] = [];
  const activeServices: VaultService[] = [];

  function openTempVault(): VaultService {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-phase4-"));
    tempDirs.push(dir);
    const service = new VaultService();
    activeServices.push(service);
    service.openVault(dir, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });
    return service;
  }

  afterEach(() => {
    while (activeServices.length > 0) {
      activeServices.pop()!.closeVault();
    }
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it("creates feature_film and tv_series with proper linked entities and supports deep duplication", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const film = createProject(ctx, {
      title: "NẮNG HỒNG TRÊN ĐỒI",
      projectType: "feature_film",
      genre: "Tâm lý",
      writingLanguage: "vi",
      targetMarket: "Việt Nam",
      scriptFormat: "vietnamese_custom",
      shortDescription: "Phim điện ảnh đầu tay",
      logline: "Một biên kịch trở về quê cũ",
      status: "in_development",
    });

    expect(film.settings?.paperSize).toBe("a4");
    expect(film.screenplays).toHaveLength(1);
    expect(film.seasons).toHaveLength(0);

    const series = createProject(ctx, {
      title: "Đêm Sài Gòn",
      projectType: "tv_series",
      genre: "Hình sự",
      writingLanguage: "vi",
      targetMarket: "",
      scriptFormat: "international",
      shortDescription: "",
      logline: "",
      status: "idea",
    });

    expect(series.seasons).toHaveLength(1);
    expect(series.seasons[0].title).toBe("Mùa 1");
    expect(series.screenplays).toHaveLength(0);

    const copy = duplicateProject(ctx, film.id, "vi");
    expect(copy.id).not.toBe(film.id);
    expect(copy.title).toBe("NẮNG HỒNG TRÊN ĐỒI (Bản sao)");
    expect(copy.screenplays).toHaveLength(1);
    expect(copy.screenplays[0].id).not.toBe(film.screenplays[0].id);

    const summary = getDashboardSummary(ctx);
    expect(summary.totalActiveProjects).toBe(3);
    expect(summary.totalScreenplays).toBe(2);
  });

  it("handles project archive, restore, soft delete, and permanent delete with physical cover asset cleanup", async () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const proj = createProject(ctx, {
      title: "Dự án có ảnh bìa",
      projectType: "short_film",
      genre: "",
      targetMarket: "",
      shortDescription: "",
      logline: "",
      status: "drafting",
    });

    const cover = await uploadAttachment(ctx, {
      fileName: "cover.png",
      mimeType: "image/png",
      base64Data: Buffer.from("fake-png-cover-bytes").toString("base64"),
      projectId: proj.id,
      altText: "Cover",
    });

    const updated = updateProject(ctx, {
      id: proj.id,
      coverImageAttachmentId: cover.id,
      settings: { paperSize: "a4", fontSizePt: 12 },
    });
    expect(updated.coverAssetUrl).toBe(`ss-asset://attachment/${cover.id}`);
    expect(updated.settings?.paperSize).toBe("a4");

    const diskPath = resolveSafeAssetPath(ctx.paths.assetsDir, cover.storagePath);
    expect(fs.existsSync(diskPath)).toBe(true);

    // Archive -> shows in archive overview, hidden from active list
    archiveProject(ctx, proj.id, true);
    expect(listProjects(ctx, { archived: false })).toHaveLength(0);
    expect(getArchiveOverview(ctx).archivedProjects).toHaveLength(1);

    // Restore -> back in active list
    restoreProject(ctx, proj.id);
    expect(listProjects(ctx, { archived: false })).toHaveLength(1);

    // Soft delete -> shows in trash, asset still exists
    await deleteProject(ctx, proj.id, false);
    expect(getArchiveOverview(ctx).trashedProjects).toHaveLength(1);
    expect(fs.existsSync(diskPath)).toBe(true);

    // Permanent delete -> removes DB rows AND physical cover file
    await deleteProject(ctx, proj.id, true);
    expect(getProjectDetail(ctx, proj.id)).toBeNull();
    expect(getArchiveOverview(ctx).trashedProjects).toHaveLength(0);
    expect(fs.existsSync(diskPath)).toBe(false);
  });

  it("supports non-destructive document versions, attachments, and Unicode Vietnamese global search", async () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const proj = createProject(ctx, {
      title: "NẮNG HỒNG",
      projectType: "feature_film",
      genre: "Tâm lý",
      targetMarket: "",
      shortDescription: "",
      logline: "Ký ức bên bến phà đêm",
      status: "drafting",
    });

    const doc = createDocument(ctx, {
      title: "Tóm tắt Bối cảnh ĐÊM",
      docType: "synopsis",
      projectId: proj.id,
      content: "Bản thảo đầu tiên trên bến phà.",
    });
    expect(doc.versions).toHaveLength(1);
    expect(doc.versions[0].versionNumber).toBe(1);

    const v2 = updateDocument(ctx, {
      id: doc.id,
      content: "Bản thảo thứ hai đã chỉnh sửa.",
      createVersion: true,
      versionLabel: "Draft 2",
    });
    expect(v2.currentRevision).toBe(2);
    expect(v2.versions).toHaveLength(2);

    // Restore v1 must create v3 non-destructively!
    const v1Id = v2.versions.find((v) => v.versionNumber === 1)!.id;
    const v3 = updateDocument(ctx, {
      id: doc.id,
      restoreVersionId: v1Id,
    });
    expect(v3.currentRevision).toBe(3);
    expect(v3.content).toBe("Bản thảo đầu tiên trên bến phà.");
    expect(v3.versions).toHaveLength(3);

    // Upload attachment to document
    const att = await uploadAttachment(ctx, {
      fileName: "ref.txt",
      mimeType: "text/plain",
      base64Data: Buffer.from("Reference note").toString("base64"),
      documentId: doc.id,
      projectId: proj.id,
      altText: "",
    });
    expect(att.assetUrl).toBe(`ss-asset://attachment/${att.id}`);

    // Global search with Vietnamese diacritic case-insensitivity
    const searchRes = globalSearch(ctx, {
      q: "nắng hồng",
      types: [],
      tag: "",
      character: "",
      location: "",
      dateFrom: "",
      dateTo: "",
    });
    expect(searchRes.results.some((r) => r.entityType === "project" && r.id === proj.id)).toBe(
      true
    );

    const docSearch = globalSearch(ctx, {
      q: "bối cảnh đêm",
      types: ["document"],
      tag: "",
      character: "",
      location: "",
      dateFrom: "",
      dateTo: "",
    });
    expect(docSearch.results).toHaveLength(1);
    expect(docSearch.results[0].href).toBe(`/documents/${doc.id}`);

    // Soft delete -> restore -> permanent delete
    await deleteDocument(ctx, doc.id, false);
    expect(listDocuments(ctx, { archived: false })).toHaveLength(0);
    restoreDocument(ctx, doc.id);
    expect(listDocuments(ctx, { archived: false })).toHaveLength(1);

    const attPath = resolveSafeAssetPath(ctx.paths.assetsDir, att.storagePath);
    await deleteDocument(ctx, doc.id, true);
    expect(getDocumentDetail(ctx, doc.id)).toBeNull();
    expect(fs.existsSync(attPath)).toBe(false);
  });
});
