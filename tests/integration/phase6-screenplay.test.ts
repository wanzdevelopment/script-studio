import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { storyBeats, timelineEvents } from "@main/database/schema";
import { createProject } from "@main/services/project.service";
import {
  compareScreenplayVersions,
  createScreenplay,
  createScreenplayVersion,
  getScreenplayWorkspace,
  reorderScenes,
  restoreScreenplayVersion,
  saveScreenplayContent,
  updateSceneMeta,
  writeScreenplayRecovery,
} from "@main/services/screenplay.service";
import {
  createStoryBeat,
  createStoryStructure,
  createTimelineEvent,
} from "@main/services/story.service";
import { VaultService } from "@main/services/vault.service";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-phase6-test",
    getAppPath: () => process.cwd(),
  },
}));

describe("Phase 6 Integration: Screenplay Editor, Dual Dialogue, Reorder, Versions & Recovery", () => {
  const tempDirs: string[] = [];
  const activeServices: VaultService[] = [];

  function openTempVault(): VaultService {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-phase6-"));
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

  it("saves dual dialogue, revision marks, syncs scenes & clears recovery journal", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const project = createProject(ctx, {
      title: "Mùa Hè Đỏ",
      projectType: "feature_film",
      scriptFormat: "vietnamese_custom",
    });

    const created = createScreenplay(ctx, {
      projectId: project.id,
      title: "Kịch bản chính thức",
    });

    expect(created.scenes).toHaveLength(1);
    expect(created.versions).toHaveLength(1);
    expect(created.versions[0].label).toBe("Draft 1");

    const baseUpdatedAt = created.screenplay.updatedAt;

    writeScreenplayRecovery(ctx, {
      screenplayId: created.screenplay.id,
      title: "Kịch bản chính thức",
      baseUpdatedAt,
      elements: [
        {
          id: "rec-1",
          type: "scene_heading",
          content: "NỘI. QUÁN CÀ PHÊ - TỐI",
          sceneId: created.scenes[0].id,
        },
      ],
    });

    const withRecovery = getScreenplayWorkspace(ctx, created.screenplay.id);
    expect(withRecovery.recoverySnapshot).not.toBeNull();
    expect(withRecovery.recoverySnapshot?.elements[0].content).toBe(
      "NỘI. QUÁN CÀ PHÊ - TỐI"
    );

    const saveRes = saveScreenplayContent(ctx, {
      screenplayId: created.screenplay.id,
      expectedUpdatedAt: baseUpdatedAt,
      elements: [
        {
          id: created.elements[0].id,
          type: "scene_heading",
          content: "NỘI. SÂN GA - ĐÊM",
          sceneId: created.scenes[0].id,
          revisionColor: "blue",
          revisionMarked: true,
        },
        {
          id: "el-char-l",
          type: "character",
          content: "AN",
          dualDialogueGroupId: "dg-test",
          dualDialogueSide: "left",
          revisionColor: "blue",
          revisionMarked: true,
        },
        {
          id: "el-dlg-l",
          type: "dialogue",
          content: "Tàu sắp chạy rồi!",
          dualDialogueGroupId: "dg-test",
          dualDialogueSide: "left",
          revisionColor: "blue",
          revisionMarked: true,
        },
        {
          id: "el-char-r",
          type: "character",
          content: "BÌNH",
          dualDialogueGroupId: "dg-test",
          dualDialogueSide: "right",
          revisionColor: "blue",
          revisionMarked: true,
        },
        {
          id: "el-dlg-r",
          type: "dialogue",
          content: "Anh chờ em một phút!",
          dualDialogueGroupId: "dg-test",
          dualDialogueSide: "right",
          revisionColor: "blue",
          revisionMarked: true,
        },
      ],
    });

    expect(saveRes.conflict).toBe(false);
    if (!saveRes.conflict) {
      const ws = saveRes.workspace;
      expect(ws.recoverySnapshot).toBeNull();
      expect(ws.elements).toHaveLength(5);
      expect(ws.elements[1].dualDialogueGroupId).toBe("dg-test");
      expect(ws.elements[1].dualDialogueSide).toBe("left");
      expect(ws.elements[3].dualDialogueSide).toBe("right");
      expect(ws.elements[0].revisionColor).toBe("blue");
      expect(ws.elements[0].revisionMarked).toBe(true);
      expect(ws.scenes[0].characters).toEqual(["AN", "BÌNH"]);
      expect(ws.screenplay.sceneCount).toBe(1);
    }
  });

  it("reorders scenes transactionally while preserving StoryBeat & TimelineEvent links", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const project = createProject(ctx, {
      title: "Dòng Chảy Thời Gian",
      projectType: "feature_film",
      scriptFormat: "international",
    });
    const screenplayId = project.screenplays[0].id;
    const initial = getScreenplayWorkspace(ctx, screenplayId);

    const savedTwoScenes = saveScreenplayContent(ctx, {
      screenplayId,
      elements: [
        {
          id: initial.elements[0].id,
          type: "scene_heading",
          content: "INT. APARTMENT - MORNING",
          sceneId: initial.scenes[0].id,
        },
        {
          id: "act-s1",
          type: "action",
          content: "First scene action.",
        },
        {
          id: "sh-s2",
          type: "scene_heading",
          content: "EXT. HARBOR - NIGHT",
        },
        {
          id: "act-s2",
          type: "action",
          content: "Second scene action.",
        },
      ],
    });
    expect(savedTwoScenes.conflict).toBe(false);
    if (savedTwoScenes.conflict) return;

    const scene1Id = savedTwoScenes.workspace.scenes[0].id;
    const scene2Id = savedTwoScenes.workspace.scenes[1].id;

    const struct = createStoryStructure(ctx, {
      projectId: project.id,
      templateType: "three_act",
      name: "Act Structure",
    });
    const beat = createStoryBeat(ctx, {
      projectId: project.id,
      storyStructureId: struct.id,
      sceneId: scene2Id,
      title: "Climax at Harbor",
    });
    const event = createTimelineEvent(ctx, {
      projectId: project.id,
      sceneId: scene2Id,
      title: "Midnight Escape",
    });

    const reordered = reorderScenes(ctx, {
      screenplayId,
      orderedSceneIds: [scene2Id, scene1Id],
    });

    expect(reordered.scenes.map((s) => s.id)).toEqual([scene2Id, scene1Id]);
    expect(reordered.scenes[0].sceneNumber).toBe("1");
    expect(reordered.scenes[1].sceneNumber).toBe("2");
    expect(reordered.elements.map((e) => e.id)).toEqual([
      "sh-s2",
      "act-s2",
      initial.elements[0].id,
      "act-s1",
    ]);

    const beatRow = ctx.db
      .select()
      .from(storyBeats)
      .where(eq(storyBeats.id, beat.id))
      .get();
    const eventRow = ctx.db
      .select()
      .from(timelineEvents)
      .where(eq(timelineEvents.id, event.id))
      .get();
    expect(beatRow?.sceneId).toBe(scene2Id);
    expect(eventRow?.sceneId).toBe(scene2Id);

    const updatedMeta = updateSceneMeta(ctx, {
      screenplayId,
      sceneId: scene2Id,
      heading: "EXT. HARBOR PIER - DAWN",
      synopsis: "Updated synopsis",
    });
    expect(updatedMeta.elements[0].content).toBe("EXT. HARBOR PIER - DAWN");
    expect(updatedMeta.scenes[0].synopsis).toBe("Updated synopsis");
  });

  it("handles conflicts, non-destructive version restore, and version diffing", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const project = createProject(ctx, {
      title: "Conflict & Revisions Test",
      projectType: "short_film",
      scriptFormat: "international",
    });
    const screenplayId = project.screenplays[0].id;
    const initial = getScreenplayWorkspace(ctx, screenplayId);

    const firstSave = saveScreenplayContent(ctx, {
      screenplayId,
      elements: [
        {
          id: initial.elements[0].id,
          type: "scene_heading",
          content: "INT. STUDIO - DAY",
          sceneId: initial.scenes[0].id,
        },
        {
          id: "el-v1",
          type: "action",
          content: "Draft one action line.",
        },
      ],
    });
    expect(firstSave.conflict).toBe(false);
    if (firstSave.conflict) return;

    const versionsAfterV2 = createScreenplayVersion(ctx, {
      screenplayId,
      label: "Blue Revision",
      revisionColor: "blue",
      notes: "Locked scene heading",
      markAsCurrent: true,
    });
    const blueVersion = versionsAfterV2.find((v) => v.label === "Blue Revision");
    expect(blueVersion?.revisionColor).toBe("blue");

    // Advance screenplay updatedAt by another save (keep heading equal so el-v1 pairs as modified word diff)
    const secondSave = saveScreenplayContent(ctx, {
      screenplayId,
      elements: [
        {
          id: initial.elements[0].id,
          type: "scene_heading",
          content: "INT. STUDIO - DAY",
          sceneId: initial.scenes[0].id,
        },
        {
          id: "el-v1",
          type: "action",
          content: "Draft two modified action line.",
        },
      ],
    });
    expect(secondSave.conflict).toBe(false);

    // Stale save triggers non-destructive conflict
    const staleConflict = saveScreenplayContent(ctx, {
      screenplayId,
      expectedUpdatedAt: "2000-01-01T00:00:00.000Z",
      elements: [],
    });
    expect(staleConflict.conflict).toBe(true);

    // Compare Blue Revision against current live draft
    const comparison = compareScreenplayVersions(ctx, {
      screenplayId,
      baseVersionId: blueVersion!.id,
      targetVersionId: "current",
    });
    expect(comparison.diff.summary.modifiedElements).toBeGreaterThanOrEqual(1);

    // Restore Blue Revision non-destructively (creates safety snapshot + restored version)
    const restored = restoreScreenplayVersion(ctx, {
      screenplayId,
      versionId: blueVersion!.id,
    });
    expect(restored.elements[1].content).toBe("Draft one action line.");
    expect(restored.versions.length).toBeGreaterThanOrEqual(4);
    expect(restored.versions[0].label).toContain("Restored");
  });
});
