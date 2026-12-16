import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3099";
const prisma = new PrismaClient();

class CookieJar {
  private cookies = new Map<string, string>();
  capture(res: Response) {
    const headers = res.headers as unknown as { getSetCookie?: () => string[] };
    const rawList =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : res.headers.get("set-cookie")
          ? [res.headers.get("set-cookie") as string]
          : [];
    for (const raw of rawList) {
      const first = raw.split(";")[0];
      if (!first) continue;
      const idx = first.indexOf("=");
      if (idx === -1) continue;
      const k = first.slice(0, idx).trim();
      const v = first.slice(idx + 1).trim();
      if (!v || raw.toLowerCase().includes("max-age=0")) this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
  }
  header() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function req(
  path: string,
  opts: { method?: string; jar?: CookieJar; json?: unknown } = {}
) {
  const headers: Record<string, string> = {};
  if (opts.jar) {
    const c = opts.jar.header();
    if (c) headers["cookie"] = c;
  }
  let body: string | undefined;
  if (opts.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.json);
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method: opts.method || "GET",
    headers,
    body,
    redirect: "manual",
  });
  if (opts.jar) opts.jar.capture(res);
  return res;
}

async function main() {
  const suffix = Date.now();
  const emailA = `qa3-a-${suffix}@example.com`;
  const emailB = `qa3-b-${suffix}@example.com`;
  const password = "StrongPassword123!";

  try {
    console.log("1. Registering User A & User B...");
    const jarA = new CookieJar();
    const jarB = new CookieJar();
    assert.equal(
      (
        await req("/api/auth/register", {
          method: "POST",
          jar: jarA,
          json: { email: emailA, password, displayName: "Story Author A", uiLanguage: "vi" },
        })
      ).status,
      201
    );
    assert.equal(
      (
        await req("/api/auth/register", {
          method: "POST",
          jar: jarB,
          json: { email: emailB, password, displayName: "Story Author B", uiLanguage: "en" },
        })
      ).status,
      201
    );

    console.log("2. Idea Bank: create with tags, favorite, convert to Project...");
    const createIdea = await req("/api/ideas", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Thành Phố Ngầm",
        coreConcept: "Một kỹ sư tìm thấy thành phố bị chôn vùi dưới lòng Hà Nội.",
        inspiration: "Phóng sự địa chất",
        genre: "Bí ẩn / Tâm lý",
        theme: "Ký ức và sự thật bị che giấu",
        category: "world",
        tags: ["hà nội", "bí ẩn"],
      },
    });
    assert.equal(createIdea.status, 201);
    const idea = (await createIdea.json()).idea;
    assert.deepEqual(idea.tags.sort(), ["bí ẩn", "hà nội"]);

    // Isolation check on idea
    assert.equal((await req(`/api/ideas/${idea.id}`, { jar: jarB })).status, 404);

    // Toggle favorite
    const favIdea = await req(`/api/ideas/${idea.id}`, {
      method: "PATCH",
      jar: jarA,
      json: { isFavorite: true },
    });
    assert.equal(favIdea.status, 200);
    assert.equal((await favIdea.json()).idea.isFavorite, true);

    // Convert idea -> Project
    const convRes = await req(`/api/ideas/${idea.id}/convert`, {
      method: "POST",
      jar: jarA,
      json: { projectType: "feature_film" },
    });
    assert.equal(convRes.status, 201);
    const conv = await convRes.json();
    const projectA = conv.project;
    assert.equal(conv.idea.convertedProjectId, projectA.id);

    // Verify StoryBible seeded with mainTheme
    const sbGet = await req(`/api/projects/${projectA.id}/story-bible`, { jar: jarA });
    assert.equal(sbGet.status, 200);
    const sbData = await sbGet.json();
    assert.equal(sbData.storyBible.mainTheme, "Ký ức và sự thật bị che giấu");

    // Ownership isolation on Story endpoints
    assert.equal(
      (await req(`/api/projects/${projectA.id}/story-bible`, { jar: jarB })).status,
      404
    );
    assert.equal(
      (await req(`/api/projects/${projectA.id}/characters`, { jar: jarB })).status,
      404
    );

    console.log("3. Logline & Synopsis: multi-version + automatic Project.logline sync...");
    const lsGet = await req(`/api/projects/${projectA.id}/logline-synopsis`, {
      jar: jarA,
    });
    assert.equal(lsGet.status, 200);

    const lsPutV2 = await req(`/api/projects/${projectA.id}/logline-synopsis`, {
      method: "PUT",
      jar: jarA,
      json: {
        slot: "logline",
        content: "Khi phát hiện hệ thống hầm cổ, một kỹ sư phải chọn giữa sự thật và an toàn gia đình.",
        createVersion: true,
        versionLabel: "Bản nén 1 câu",
      },
    });
    assert.equal(lsPutV2.status, 200);
    const lsV2Json = await lsPutV2.json();
    const loglineSlot = lsV2Json.slots.find(
      (s: { slot: string }) => s.slot === "logline"
    );
    assert.equal(loglineSlot.document.versions.length, 2);

    // Verify Project.logline synced
    const projCheck = await req(`/api/projects/${projectA.id}`, { jar: jarA });
    const projJson = await projCheck.json();
    assert.ok(projJson.project.logline.includes("hệ thống hầm cổ"));

    // Non-destructive restore of v1
    const v1Id = loglineSlot.document.versions[1].id;
    const lsRestore = await req(`/api/projects/${projectA.id}/logline-synopsis`, {
      method: "PUT",
      jar: jarA,
      json: { slot: "logline", restoreVersionId: v1Id },
    });
    assert.equal(lsRestore.status, 200);
    const restoredSlot = (await lsRestore.json()).slots.find(
      (s: { slot: string }) => s.slot === "logline"
    );
    assert.equal(restoredSlot.document.versions.length, 3);

    console.log("4. Story Bible & Story Elements...");
    const sbPatch = await req(`/api/projects/${projectA.id}/story-bible`, {
      method: "PATCH",
      jar: jarA,
      json: {
        spatialSetting: "Hà Nội & hệ thống địa đạo thế kỷ 19",
        nonNegotiableCanon: "Không có phép thuật; mọi hiện tượng đều có cơ sở địa chất.",
        customSections: [{ id: "cs1", title: "Hệ thống ký hiệu cổ", content: "Ký hiệu đá vôi" }],
      },
    });
    assert.equal(sbPatch.status, 200);
    assert.equal(
      (await sbPatch.json()).storyBible.spatialSetting,
      "Hà Nội & hệ thống địa đạo thế kỷ 19"
    );

    const elCreate = await req(`/api/projects/${projectA.id}/story-elements`, {
      method: "POST",
      jar: jarA,
      json: {
        category: "location",
        title: "Giếng Gió Số 4",
        summary: "Lối xuống tầng hầm thứ hai",
      },
    });
    assert.equal(elCreate.status, 201);
    const storyEl = (await elCreate.json()).element;

    console.log("5. Characters, Relationships, Shared Universe & Scene Appearance Consistency...");
    const c1Res = await req(`/api/projects/${projectA.id}/characters`, {
      method: "POST",
      jar: jarA,
      json: {
        name: "Kỹ sư Minh",
        role: "protagonist",
        isUniverseShared: true,
        universeTag: "Underground Universe",
        psychologicalProfile: { internalConflict: "Sợ độ sâu nhưng ám ảnh sự thật" },
      },
    });
    assert.equal(c1Res.status, 201);
    const char1 = (await c1Res.json()).character;

    const c2Res = await req(`/api/projects/${projectA.id}/characters`, {
      method: "POST",
      jar: jarA,
      json: { name: "Tiến sĩ Lan", role: "mentor" },
    });
    assert.equal(c2Res.status, 201);
    const char2 = (await c2Res.json()).character;

    const relRes = await req(`/api/projects/${projectA.id}/relationships`, {
      method: "POST",
      jar: jarA,
      json: {
        sourceCharacterId: char1.id,
        targetCharacterId: char2.id,
        relationshipType: "rivalry",
        description: "Bất đồng về việc công bố di chỉ",
      },
    });
    assert.equal(relRes.status, 201);

    // Create second project and link shared universe character
    const proj2Res = await req("/api/projects", {
      method: "POST",
      jar: jarA,
      json: { title: "Ngoại Truyện Tiến Sĩ" },
    });
    const projectB = (await proj2Res.json()).project;

    const linkRes = await req(`/api/projects/${projectB.id}/characters`, {
      method: "POST",
      jar: jarA,
      json: { linkExistingCharacterId: char1.id },
    });
    assert.equal(linkRes.status, 201);

    // Edit char1 name in projectA -> verify projectB reflects updated name immediately
    await req(`/api/projects/${projectA.id}/characters/${char1.id}`, {
      method: "PATCH",
      jar: jarA,
      json: { name: "Trần Nhật Minh" },
    });
    const charsProjB = await (
      await req(`/api/projects/${projectB.id}/characters`, { jar: jarA })
    ).json();
    assert.equal(charsProjB.characters[0].name, "Trần Nhật Minh");

    // Link char1 to a Screenplay Scene and verify Scene Appearance updates
    const spList = await (
      await req(`/api/projects/${projectA.id}/screenplays`, { jar: jarA })
    ).json();
    const spId = spList.screenplays[0].id as string;
    const spSave = await req(`/api/screenplays/${spId}/content`, {
      method: "PUT",
      jar: jarA,
      json: {
        elements: [
          { id: "e1", type: "scene_heading", content: "NỘI. GIẾNG GIÓ SỐ 4 - ĐÊM" },
          { id: "e2", type: "action", content: "Đèn pin quét qua vách đá ẩm ướt." },
        ],
      },
    });
    assert.equal(spSave.status, 200);
    const scene1Id = (await spSave.json()).scenes[0].id as string;

    const linkSceneChar = await req(`/api/screenplays/${spId}/scenes/${scene1Id}`, {
      method: "PATCH",
      jar: jarA,
      json: { characterIds: [char1.id] },
    });
    assert.equal(linkSceneChar.status, 200);

    const charsProjA = await (
      await req(`/api/projects/${projectA.id}/characters`, { jar: jarA })
    ).json();
    const updatedChar1 = charsProjA.characters.find(
      (c: { id: string }) => c.id === char1.id
    );
    assert.equal(updatedChar1.appearances.length, 1);
    assert.equal(updatedChar1.appearances[0].id, scene1Id);

    console.log("6. Plot Structure & Beat Sheet with drag-drop reorder...");
    const stRes = await req(`/api/projects/${projectA.id}/structures`, {
      method: "POST",
      jar: jarA,
      json: { templateType: "save_the_cat", name: "Save the Cat Draft" },
    });
    assert.equal(stRes.status, 201);
    const structure = (await stRes.json()).structure;
    assert.ok(structure.sections.length >= 5);

    const b1 = (
      await (
        await req(`/api/projects/${projectA.id}/beats`, {
          method: "POST",
          jar: jarA,
          json: { title: "Opening Image", sceneId: scene1Id },
        })
      ).json()
    ).beat;
    const b2 = (
      await (
        await req(`/api/projects/${projectA.id}/beats`, {
          method: "POST",
          jar: jarA,
          json: { title: "Catalyst", sceneId: scene1Id },
        })
      ).json()
    ).beat;

    const reorderBeats = await req(`/api/projects/${projectA.id}/beats/reorder`, {
      method: "POST",
      jar: jarA,
      json: { orderedBeatIds: [b2.id, b1.id] },
    });
    assert.equal(reorderBeats.status, 200);
    const beatsAfter = (await reorderBeats.json()).beats;
    assert.equal(beatsAfter[0].id, b2.id);
    assert.equal(beatsAfter[1].id, b1.id);

    console.log("7. Dual Timeline (Story Chronology vs Narrative Order)...");
    const ev1 = (
      await (
        await req(`/api/projects/${projectA.id}/timeline`, {
          method: "POST",
          jar: jarA,
          json: {
            title: "Năm 1954: Niêm phong cửa hầm",
            storyDateLabel: "1954",
            chronologyOrder: 1,
            narrativeOrder: 2,
          },
        })
      ).json()
    ).event;
    const ev2 = (
      await (
        await req(`/api/projects/${projectA.id}/timeline`, {
          method: "POST",
          jar: jarA,
          json: {
            title: "Hiện tại: Mở nắp giếng gió",
            storyDateLabel: "2026",
            chronologyOrder: 2,
            narrativeOrder: 1,
            sceneId: scene1Id,
          },
        })
      ).json()
    ).event;
    assert.equal(ev1.chronologyOrder, 1);
    assert.equal(ev1.narrativeOrder, 2);
    assert.equal(ev2.chronologyOrder, 2);
    assert.equal(ev2.narrativeOrder, 1);

    console.log("8. Notes & Research with tags, citations & search...");
    const noteRes = await req(`/api/projects/${projectA.id}/notes`, {
      method: "POST",
      jar: jarA,
      json: {
        title: "Tài liệu địa chất khu vực",
        content: "Mực nước ngầm mùa mưa dâng cao 2m.",
        chapterOrAct: "Hồi I",
        sourceCitation: "Viện Địa chất 2021",
        characterId: char1.id,
        sceneId: scene1Id,
        storyElementId: storyEl.id,
        tags: ["địa chất", "nghiên cứu"],
      },
    });
    assert.equal(noteRes.status, 201);

    const noteSearch = await req(
      `/api/projects/${projectA.id}/notes?q=%C4%91%E1%BB%8Ba%20ch%E1%BA%A5t&tag=${encodeURIComponent("địa chất")}`,
      { jar: jarA }
    );
    assert.equal(noteSearch.status, 200);
    assert.equal((await noteSearch.json()).notes.length, 1);

    console.log("9. SSR Smoke Tests (/ideas, /projects/[id]/story)...");
    assert.equal((await req("/ideas", { jar: jarA })).status, 200);
    assert.equal(
      (await req(`/projects/${projectA.id}/story`, { jar: jarA })).status,
      200
    );

    console.log("ALL PHASE 3 QA ASSERTIONS PASSED!");
  } finally {
    console.log("Cleaning up Phase 3 QA test users...");
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("PHASE 3 QA FAILED:", err);
  process.exit(1);
});
