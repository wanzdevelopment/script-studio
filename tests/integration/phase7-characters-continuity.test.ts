import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { sceneCharacters } from "@main/database/schema";
import {
  createOrLinkCharacter,
  createRelationship,
  deleteCharacter,
  deleteRelationship,
  getProjectCharactersHub,
  syncSceneCharacterLinks,
  updateCharacter,
  updateRelationship,
} from "@main/services/character.service";
import {
  checkContinuityWarnings,
  createContinuityEntry,
  deleteContinuityEntry,
  getContinuityHub,
  updateContinuityEntry,
} from "@main/services/continuity.service";
import { createProject } from "@main/services/project.service";
import {
  getScreenplayWorkspace,
  saveScreenplayContent,
} from "@main/services/screenplay.service";
import {
  createEpisode,
  getSeriesHub,
} from "@main/services/series.service";
import { VaultService } from "@main/services/vault.service";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-phase7-test",
    getAppPath: () => process.cwd(),
  },
}));

describe("Phase 7 Integration: Characters, Universe Sharing, Relationships, Scene Sync & Continuity", () => {
  const tempDirs: string[] = [];
  const activeServices: VaultService[] = [];

  function openTempVault(): VaultService {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-phase7-"));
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

  it("manages Character dossier profiles, Shared Universe linking & safe project unlink", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const projA = createProject(ctx, {
      title: "Vũ Trụ Phương Nam - Phần 1",
      projectType: "feature_film",
      scriptFormat: "vietnamese_custom",
    });
    const projB = createProject(ctx, {
      title: "Vũ Trụ Phương Nam - Ngoại Truyện",
      projectType: "short_film",
      scriptFormat: "vietnamese_custom",
    });

    const minh = createOrLinkCharacter(ctx, {
      projectId: projA.id,
      name: "Nguyễn Minh",
      nickname: "MINH",
      role: "protagonist",
      isUniverseShared: true,
      universeTag: "Phương Nam Universe",
    });

    const updatedMinh = updateCharacter(ctx, {
      projectId: projA.id,
      id: minh.id,
      occupation: "Thám tử tư",
      physicalProfile: {
        appearance: "Cao gầy, sẹo nhỏ trên lông mày trái",
        height: "1m78",
        bodyType: "Slim",
        hair: "Đen ngắn",
        eyes: "Nâu",
        distinctiveFeatures: "Vết sẹo lông mày trái",
        clothingStyle: "Áo khoác kaki cũ",
      },
      psychologicalProfile: {
        personality: "Điềm tĩnh nhưng ám ảnh sự thật",
        strengths: "Quan sát tinh tế",
        weaknesses: "Cố chấp",
        fears: "Mất đồng đội",
        desires: "Phá vụ án 10 năm trước",
        needs: "Học cách tin tưởng người khác",
        beliefs: "Sự thật không thể chôn vùi",
        values: "Công lý",
        internalConflict: "Tội lỗi quá khứ",
        externalConflict: "Thế lực ngầm cản trở",
      },
      developmentProfile: {
        background: "Cựu điều tra viên",
        backstory: "Rời ngành sau vụ cháy kho cảng",
        motivation: "Tìm ra thủ phạm phóng hỏa",
        characterArc: "Từ đơn độc sang tin tưởng đồng đội",
        relationshipsSummary: "Đối đầu và cộng tác với Lan",
        majorDecisions: "Từ chối thỏa hiệp im lặng",
        turningPoints: "Phát hiện quyển sổ tay của cha",
        finalState: "Thanh thản khép lại hồ sơ",
      },
    });

    expect(updatedMinh.occupation).toBe("Thám tử tư");
    expect(updatedMinh.physicalProfile.distinctiveFeatures).toBe(
      "Vết sẹo lông mày trái"
    );
    expect(updatedMinh.developmentProfile.characterArc).toContain("đồng đội");

    // ProjB sees Minh in universe candidates before linking
    const hubBBefore = getProjectCharactersHub(ctx, projB.id);
    expect(hubBBefore.universeCharacters.map((u) => u.id)).toContain(minh.id);

    const linked = createOrLinkCharacter(ctx, {
      projectId: projB.id,
      linkExistingCharacterId: minh.id,
    });
    expect(linked.isLinkedFromOtherProject).toBe(true);

    // Deleting from ProjB only unlinks project_characters; ProjA keeps Minh intact!
    const unlinkRes = deleteCharacter(ctx, projB.id, minh.id);
    expect(unlinkRes.unlinkedOnly).toBe(true);

    const hubAAfter = getProjectCharactersHub(ctx, projA.id);
    expect(hubAAfter.characters.map((c) => c.id)).toContain(minh.id);
    const hubBAfter = getProjectCharactersHub(ctx, projB.id);
    expect(hubBAfter.characters).toHaveLength(0);
  });

  it("manages Character Relationships CRUD and prevents self-loops", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const proj = createProject(ctx, {
      title: "Mối Quan Hệ",
      projectType: "feature_film",
      scriptFormat: "international",
    });

    const a = createOrLinkCharacter(ctx, {
      projectId: proj.id,
      name: "Alice",
      role: "protagonist",
    });
    const b = createOrLinkCharacter(ctx, {
      projectId: proj.id,
      name: "Bob",
      role: "antagonist",
    });

    expect(() =>
      createRelationship(ctx, {
        projectId: proj.id,
        sourceCharacterId: a.id,
        targetCharacterId: a.id,
        relationshipType: "rivalry",
      })
    ).toThrow();

    const rel = createRelationship(ctx, {
      projectId: proj.id,
      sourceCharacterId: a.id,
      targetCharacterId: b.id,
      relationshipType: "rivalry",
      customLabel: "Old Partners",
      isBidirectional: true,
    });
    expect(rel.sourceCharacter.name).toBe("Alice");
    expect(rel.targetCharacter.name).toBe("Bob");

    const updatedRel = updateRelationship(ctx, {
      projectId: proj.id,
      id: rel.id,
      relationshipType: "enemy",
      isBidirectional: false,
    });
    expect(updatedRel.relationshipType).toBe("enemy");
    expect(updatedRel.isBidirectional).toBe(false);

    deleteRelationship(ctx, proj.id, rel.id);
    const hub = getProjectCharactersHub(ctx, proj.id);
    expect(hub.relationships).toHaveLength(0);
  });

  it("auto-syncs spoken SceneCharacters on save, tracks Continuity Matrix & deterministic warnings", () => {
    const service = openTempVault();
    const ctx = service.requireActiveContext();

    const series = createProject(ctx, {
      title: "Đêm Sương Mù",
      projectType: "tv_series",
      scriptFormat: "vietnamese_custom",
    });
    const season = getSeriesHub(ctx, series.id).seasons[0];
    const ep1 = createEpisode(ctx, {
      projectId: series.id,
      seasonId: season.id,
      title: "Tập 1: Khởi đầu",
    });

    const minh = createOrLinkCharacter(ctx, {
      projectId: series.id,
      name: "MINH",
      role: "protagonist",
    });
    const silentObserver = createOrLinkCharacter(ctx, {
      projectId: series.id,
      name: "ĐẶNG VŨ",
      role: "supporting",
    });

    const spId = ep1.primaryScreenplay!.id;
    const ws = getScreenplayWorkspace(ctx, spId);
    const scene1Id = ws.scenes[0].id;

    // Save screenplay with MINH (registered) and KẺ LẠ (unregistered)
    saveScreenplayContent(ctx, {
      screenplayId: spId,
      elements: [
        {
          id: ws.elements[0].id,
          type: "scene_heading",
          content: "NỘI. BẾN PHÀ - ĐÊM",
          sceneId: scene1Id,
        },
        {
          id: "el-c1",
          type: "character",
          content: "MINH (V.O.)",
        },
        {
          id: "el-d1",
          type: "dialogue",
          content: "Đêm nay trời nhiều sương.",
        },
        {
          id: "el-c2",
          type: "character",
          content: "KẺ LẠ",
        },
        {
          id: "el-d2",
          type: "dialogue",
          content: "Đứng lại!",
        },
      ],
    });

    // MINH was automatically added to scene_characters!
    const autoLinked = ctx.db
      .select()
      .from(sceneCharacters)
      .where(
        and(
          eq(sceneCharacters.sceneId, scene1Id),
          eq(sceneCharacters.characterId, minh.id)
        )
      )
      .all();
    expect(autoLinked).toHaveLength(1);

    // Manually tag silentObserver into scene_characters
    syncSceneCharacterLinks(ctx, {
      screenplayId: spId,
      sceneId: scene1Id,
      characterIds: [minh.id, silentObserver.id],
    });

    const charHub = getProjectCharactersHub(ctx, series.id);
    const silentDto = charHub.characters.find((c) => c.id === silentObserver.id)!;
    expect(silentDto.appearances.map((a) => a.sceneId)).toContain(scene1Id);

    // Create high-severity continuity entry & transition resolvedAt
    const entry = createContinuityEntry(ctx, {
      projectId: series.id,
      title: "Vết bùn trên gấu áo khoác của Minh",
      details: "Cảnh sau áo khoác lại sạch tinh — cần kiểm tra lại.",
      category: "costume",
      severity: "high",
      episodeId: ep1.id,
      sceneId: scene1Id,
      characterId: minh.id,
    });
    expect(entry.status).toBe("open");
    expect(entry.resolvedAt).toBeNull();

    // Deterministic checker detects BOTH unregistered speaker KẺ LẠ and open high-severity issue
    const warnings = checkContinuityWarnings(ctx, series.id);
    expect(
      warnings.some(
        (w) => w.code === "UNREGISTERED_SPEAKER" && w.characterName === "KẺ LẠ"
      )
    ).toBe(true);
    expect(
      warnings.some(
        (w) => w.code === "OPEN_HIGH_SEVERITY" && w.entryId === entry.id
      )
    ).toBe(true);

    // Verify Continuity Hub summary + Matrix counts before resolving
    const contHub = getContinuityHub(ctx, { projectId: series.id });
    expect(contHub.summary.highOrCriticalOpen).toBe(1);
    expect(contHub.matrixColumns[0].label).toBe("S1E1");
    const minhRow = contHub.matrixRows.find((r) => r.characterId === minh.id)!;
    expect(minhRow.cells[0].sceneCount).toBe(1);
    expect(minhRow.cells[0].openIssueCount).toBe(1);

    // Resolve -> resolvedAt populated; Reopen -> cleared; Delete -> excluded
    const resolved = updateContinuityEntry(ctx, {
      projectId: series.id,
      id: entry.id,
      status: "resolved",
    });
    expect(resolved.resolvedAt).not.toBeNull();

    const reopened = updateContinuityEntry(ctx, {
      projectId: series.id,
      id: entry.id,
      status: "open",
    });
    expect(reopened.resolvedAt).toBeNull();

    deleteContinuityEntry(ctx, series.id, entry.id);
    const afterDelete = getContinuityHub(ctx, { projectId: series.id });
    expect(afterDelete.summary.total).toBe(0);
  });
});
