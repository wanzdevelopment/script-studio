import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  convertIdeaToProject,
  createIdea,
  deleteIdea,
  listIdeas,
  updateIdea,
} from "@main/services/idea.service";
import { createProject } from "@main/services/project.service";
import {
  createEpisode,
  createSeason,
  getSeriesHub,
  reorderEpisodes,
} from "@main/services/series.service";
import {
  createNote,
  createStoryArc,
  createStoryBeat,
  createStoryElement,
  createStoryStructure,
  createTimelineEvent,
  getStoryHub,
  reorderStoryBeats,
  saveSynopsisSlot,
  updateStoryBible,
} from "@main/services/story.service";
import { VaultService } from "@main/services/vault.service";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-phase5-test",
    getAppPath: () => process.cwd(),
  },
}));

describe("Phase 5 Integration: Idea Bank, Story Development & Series Hub", () => {
  const tempDirs: string[] = [];
  const activeServices: VaultService[] = [];

  function openTempVault(): VaultService {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-phase5-"));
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

  it("manages Idea Bank and converts an idea into a full Project atomically", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const idea = createIdea(ctx, {
      title: "Chuyến tàu cuối năm",
      coreConcept: "Hai người lạ gặp nhau trên chuyến tàu Bắc Nam đêm giao thừa.",
      genre: "Tâm lý",
      theme: "Sự tha thứ và khởi đầu mới",
      notes: "Ghi chú nghiên cứu ga Hà Nội thập niên 90",
      isFavorite: true,
    });

    expect(listIdeas(ctx, { favoriteOnly: true })).toHaveLength(1);

    const updated = updateIdea(ctx, {
      id: idea.id,
      inspiration: "Ký ức sân ga",
    });
    expect(updated.inspiration).toBe("Ký ức sân ga");

    const converted = convertIdeaToProject(ctx, {
      id: idea.id,
      projectType: "feature_film",
      scriptFormat: "vietnamese_custom",
    });
    expect(converted.idea.convertedProjectId).toBe(converted.project.id);
    expect(converted.project.screenplays).toHaveLength(1);

    const hub = getStoryHub(ctx, converted.project.id);
    expect(hub.storyBible.mainTheme).toBe("Sự tha thứ và khởi đầu mới");
    expect(hub.storyBible.worldOverview).toBe(
      "Ghi chú nghiên cứu ga Hà Nội thập niên 90"
    );

    const tempIdea = createIdea(ctx, { title: "Ý tưởng nháp xóa" });
    deleteIdea(ctx, tempIdea.id);
    expect(listIdeas(ctx)).toHaveLength(1);
  });

  it("manages 5 synopsis slots, Story Bible, Arcs, Structures, Beat reorder, Dual Timeline & tagged Notes", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const proj = createProject(ctx, {
      title: "Dòng Sông Ký Ức",
      projectType: "feature_film",
      logline: "Logline ban đầu",
    });

    const initialHub = getStoryHub(ctx, proj.id);
    expect(initialHub.synopsisSlots).toHaveLength(5);

    const slotV2 = saveSynopsisSlot(ctx, {
      projectId: proj.id,
      slot: "logline",
      content: "Logline chỉnh sửa lần 2",
      createVersion: true,
      versionLabel: "Draft 2",
    });
    expect(slotV2.currentRevision).toBe(2);
    expect(slotV2.versions).toHaveLength(2);

    const v1Id = slotV2.versions.find((v) => v.versionNumber === 1)!.id;
    const restored = saveSynopsisSlot(ctx, {
      projectId: proj.id,
      slot: "logline",
      restoreVersionId: v1Id,
    });
    expect(restored.currentRevision).toBe(3);
    expect(restored.content).toBe("Logline ban đầu");

    updateStoryBible(ctx, {
      projectId: proj.id,
      spatialSetting: "Miền Tây sông nước",
      nonNegotiableCanon: "Không có phép thuật siêu nhiên",
    });

    createStoryElement(ctx, {
      projectId: proj.id,
      category: "location",
      title: "Bến phà cũ",
      summary: "Nơi chia tay năm 1998",
    });

    const arc = createStoryArc(ctx, {
      projectId: proj.id,
      title: "Tuyến chuộc lỗi của Minh",
      arcType: "character",
      status: "active",
      startingState: "Trốn chạy quá khứ",
      turningPoint: "Gặp lại em gái ở bến phà",
      endingState: "Đối diện sự thật",
    });

    const struct = createStoryStructure(ctx, {
      projectId: proj.id,
      name: "Cấu trúc 3 hồi chuẩn",
      templateType: "three_act",
      locale: "vi",
    });
    expect(struct.sections).toHaveLength(4);

    const b1 = createStoryBeat(ctx, {
      projectId: proj.id,
      storyStructureId: struct.id,
      storyArcId: arc.id,
      title: "Beat 1: Biến cố khơi mào",
    });
    const b2 = createStoryBeat(ctx, {
      projectId: proj.id,
      storyStructureId: struct.id,
      storyArcId: arc.id,
      title: "Beat 2: Vượt ngưỡng",
    });

    const reordered = reorderStoryBeats(ctx, {
      projectId: proj.id,
      orderedBeatIds: [b2.id, b1.id],
    });
    expect(reordered.map((b) => b.id)).toEqual([b2.id, b1.id]);
    expect(reordered[0].storyArcId).toBe(arc.id);

    createTimelineEvent(ctx, {
      projectId: proj.id,
      title: "Hồi tưởng 1998",
      chronologyOrder: 1,
      narrativeOrder: 5,
    });
    createTimelineEvent(ctx, {
      projectId: proj.id,
      title: "Hiện tại 2026",
      chronologyOrder: 2,
      narrativeOrder: 1,
    });

    const note = createNote(ctx, {
      projectId: proj.id,
      title: "Tư liệu phà Hậu Giang",
      content: "Lịch chạy phà đêm",
      tags: ["bối cảnh", "lịch sử"],
    });
    expect(note.tags).toEqual(["bối cảnh", "lịch sử"]);

    const finalHub = getStoryHub(ctx, proj.id);
    expect(finalHub.storyBible.spatialSetting).toBe("Miền Tây sông nước");
    expect(finalHub.storyElements).toHaveLength(1);
    expect(finalHub.storyArcs).toHaveLength(1);
    expect(finalHub.timelineEvents).toHaveLength(2);
    expect(finalHub.notes).toHaveLength(1);
  });

  it("manages Series Seasons, auto-creates Episode Screenplays, and reorders Episodes atomically", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const seriesProj = createProject(ctx, {
      title: "Bóng Tối Thành Phố",
      projectType: "tv_series",
      writingLanguage: "vi",
    });

    const initialHub = getSeriesHub(ctx, seriesProj.id);
    expect(initialHub.seasons).toHaveLength(1);
    const season1 = initialHub.seasons[0];

    const season2 = createSeason(ctx, {
      projectId: seriesProj.id,
      title: "Mùa 2 — Giao lộ",
    });
    expect(season2.seasonNumber).toBe(2);

    const ep1 = createEpisode(ctx, {
      projectId: seriesProj.id,
      seasonId: season1.id,
      title: "Tập mở màn",
    });
    const ep2 = createEpisode(ctx, {
      projectId: seriesProj.id,
      seasonId: season1.id,
      title: "Nhân chứng thứ hai",
    });

    expect(ep1.primaryScreenplay).not.toBeNull();
    expect(ep2.primaryScreenplay).not.toBeNull();

    const reordered = reorderEpisodes(ctx, {
      projectId: seriesProj.id,
      seasonId: season1.id,
      orderedEpisodeIds: [ep2.id, ep1.id],
      renumber: true,
    });
    expect(reordered[0].id).toBe(ep2.id);
    expect(reordered[0].episodeNumber).toBe(1);
    expect(reordered[1].id).toBe(ep1.id);
    expect(reordered[1].episodeNumber).toBe(2);

    expect(service.verifyIntegrity().ok).toBe(true);
  });
});
