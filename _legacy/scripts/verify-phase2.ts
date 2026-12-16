import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { compareScreenplaySnapshots } from "../src/lib/screenplay/diff";
import {
  detectElementTypeFromText,
  getNextElementOnEnter,
  getNextElementOnTab,
  parseSceneHeading,
} from "../src/lib/screenplay/formatting";
import { paginateScreenplay } from "../src/lib/screenplay/pagination";
import { parsePastedTextToElements } from "../src/lib/screenplay/parser";
import { resolveScreenplaySettings } from "../src/lib/screenplay/server";
import type { ClientScriptElement } from "../src/lib/screenplay/types";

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

function runUnitTests() {
  console.log("Unit 1: formatting.ts (International & Vietnamese sluglines, Tab/Enter, detection)...");
  const intlParsed = parseSceneHeading("INT. COFFEE SHOP - NIGHT");
  assert.equal(intlParsed.intExt, "INT.");
  assert.equal(intlParsed.location, "COFFEE SHOP");
  assert.equal(intlParsed.timeOfDay, "NIGHT");

  const viParsed = parseSceneHeading("NỘI. QUÁN CÀ PHÊ CŨ - ĐÊM");
  assert.equal(viParsed.intExt, "NỘI.");
  assert.equal(viParsed.location, "QUÁN CÀ PHÊ CŨ");
  assert.equal(viParsed.timeOfDay, "ĐÊM");

  assert.equal(detectElementTypeFromText("action", "INT. "), "scene_heading");
  assert.equal(detectElementTypeFromText("action", "NỘI. "), "scene_heading");
  assert.equal(detectElementTypeFromText("action", "CUT TO:"), "transition");
  assert.equal(detectElementTypeFromText("dialogue", "("), "parenthetical");

  assert.equal(getNextElementOnEnter("scene_heading", false), "action");
  assert.equal(getNextElementOnEnter("character", false), "dialogue");
  assert.equal(getNextElementOnEnter("dialogue", false), "action");
  assert.equal(getNextElementOnEnter("transition", false), "scene_heading");
  assert.equal(
    getNextElementOnTab("dialogue", false, "character", true),
    "parenthetical"
  );

  console.log("Unit 2: parser.ts (multi-line Fountain/screenplay paste)...");
  const pasted = parsePastedTextToElements(
    "INT. LIBRARY - DAY\n\nRain taps the glass.\n\nLINH\n(quietly)\nWe have to leave now.\n\nCUT TO:"
  );
  assert.deepEqual(
    pasted.map((p) => p.type),
    ["scene_heading", "action", "character", "parenthetical", "dialogue", "transition"]
  );

  console.log("Unit 3: pagination.ts (multi-page split + orphan protection)...");
  const settings = resolveScreenplaySettings("international", null);
  const longEls: ClientScriptElement[] = [];
  for (let s = 1; s <= 4; s += 1) {
    longEls.push({
      id: `sh_${s}`,
      type: "scene_heading",
      content: `INT. ROOM ${s} - NIGHT`,
      sortOrder: longEls.length,
      sceneId: null,
    });
    for (let k = 0; k < 35; k += 1) {
      longEls.push({
        id: `el_${s}_${k}`,
        type: k % 3 === 0 ? "action" : k % 3 === 1 ? "character" : "dialogue",
        content:
          k % 3 === 1
            ? "MINH"
            : "This is a realistic line of action or spoken dialogue across multiple words to verify accurate screenplay pagination.",
        sortOrder: longEls.length,
        sceneId: null,
      });
    }
  }
  const paged = paginateScreenplay(longEls, settings);
  assert.ok(paged.pageCount > 1, `Expected >1 pages, got ${paged.pageCount}`);
  assert.equal(paged.sceneCount, 4);
  assert.ok(paged.wordCount > 100);
  // Ensure no page ends with an orphaned scene_heading or character
  for (let p = 0; p < paged.pages.length - 1; p += 1) {
    const lastEl = paged.pages[p].elements.at(-1)?.element;
    assert.notEqual(
      lastEl?.type,
      "scene_heading",
      `Page ${p + 1} ended with orphaned scene_heading`
    );
    assert.notEqual(
      lastEl?.type,
      "character",
      `Page ${p + 1} ended with orphaned character cue`
    );
  }

  console.log("Unit 4: diff.ts (added, removed, modified, moved scenes)...");
  const diff = compareScreenplaySnapshots(
    [
      { id: "1", type: "scene_heading", content: "INT. CAFE - DAY", sceneId: "s1" },
      { id: "2", type: "action", content: "Linh sits alone.", sceneId: "s1" },
      { id: "3", type: "scene_heading", content: "EXT. STREET - NIGHT", sceneId: "s2" },
    ],
    [
      { id: "3", type: "scene_heading", content: "EXT. STREET - NIGHT", sceneId: "s2" },
      { id: "1", type: "scene_heading", content: "INT. CAFE - DAY", sceneId: "s1" },
      { id: "2", type: "action", content: "Linh sits quietly alone.", sceneId: "s1" },
      { id: "4", type: "transition", content: "CUT TO:", sceneId: "s1" },
    ]
  );
  assert.equal(diff.summary.movedScenes, 2);
  assert.equal(diff.summary.modifiedElements, 1);
  assert.ok(diff.summary.addedElements >= 1);
}

async function runIntegrationTests() {
  const suffix = Date.now();
  const emailA = `qa2-a-${suffix}@example.com`;
  const emailB = `qa2-b-${suffix}@example.com`;
  const password = "StrongPassword123!";

  try {
    console.log("E2E 1: Register User A & User B...");
    const jarA = new CookieJar();
    const jarB = new CookieJar();
    const rA = await req("/api/auth/register", {
      method: "POST",
      jar: jarA,
      json: { email: emailA, password, displayName: "Screenwriter A", uiLanguage: "vi" },
    });
    assert.equal(rA.status, 201);
    const rB = await req("/api/auth/register", {
      method: "POST",
      jar: jarB,
      json: { email: emailB, password, displayName: "Screenwriter B", uiLanguage: "en" },
    });
    assert.equal(rB.status, 201);

    console.log("E2E 2: Create project & screenplay...");
    const projRes = await req("/api/projects", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Chuyến Tàu Đêm",
        projectType: "feature_film",
        scriptFormat: "vietnamese_custom",
      },
    });
    assert.equal(projRes.status, 201);
    const project = (await projRes.json()).project;
    const screenplayId = project.screenplays[0].id as string;

    console.log("E2E 3: Cross-user ownership isolation...");
    const bGet = await req(`/api/screenplays/${screenplayId}`, { jar: jarB });
    assert.equal(bGet.status, 404);
    const bPut = await req(`/api/screenplays/${screenplayId}/content`, {
      method: "PUT",
      jar: jarB,
      json: { elements: [] },
    });
    assert.equal(bPut.status, 404);

    console.log("E2E 4: Save 120+ Vietnamese + International elements across 4 scenes...");
    const elementsPayload: Array<{ id: string; type: string; content: string }> = [];
    for (let s = 1; s <= 4; s += 1) {
      elementsPayload.push({
        id: `qa_sh_${s}`,
        type: "scene_heading",
        content: `NỘI. TOA TÀU SỐ ${s} - ĐÊM`,
      });
      elementsPayload.push({
        id: `qa_dn_${s}`,
        type: "director_note",
        content: `[Ghi chú đạo diễn: ánh sáng đèn vàng hắt qua cửa kính cảnh ${s}]`,
      });
      for (let k = 0; k < 30; k += 1) {
        elementsPayload.push({
          id: `qa_b_${s}_${k}`,
          type: k % 3 === 0 ? "action" : k % 3 === 1 ? "character" : "dialogue",
          content:
            k % 3 === 1
              ? "MINH"
              : "Đoàn tàu lăn bánh chậm rãi qua cây cầu sắt cũ kỹ trong màn sương dày đặc của đêm cuối đông.",
        });
      }
    }

    const saveRes = await req(`/api/screenplays/${screenplayId}/content`, {
      method: "PUT",
      jar: jarA,
      json: { elements: elementsPayload },
    });
    assert.equal(saveRes.status, 200);
    const saved = await saveRes.json();
    assert.equal(saved.screenplay.sceneCount, 4);
    assert.ok(saved.screenplay.pageCount > 1);
    assert.ok(saved.screenplay.wordCount > 500);
    const scene2Id = saved.scenes[1].id as string;
    const staleTimestamp = saved.screenplay.updatedAt as string;

    console.log("E2E 5: Attach StoryBeat to Scene 2, reorder scenes, verify StoryBeat link intact...");
    const beat = await prisma.storyBeat.create({
      data: {
        projectId: project.id,
        sceneId: scene2Id,
        title: "Midpoint Confrontation",
        sortOrder: 1,
      },
    });

    const reorderedIds = [
      saved.scenes[2].id,
      saved.scenes[1].id,
      saved.scenes[0].id,
      saved.scenes[3].id,
    ];
    const reorderRes = await req(`/api/screenplays/${screenplayId}/scenes/reorder`, {
      method: "POST",
      jar: jarA,
      json: { orderedSceneIds: reorderedIds },
    });
    assert.equal(reorderRes.status, 200);
    const reordered = await reorderRes.json();
    assert.equal(reordered.scenes[1].id, scene2Id);
    assert.equal(reordered.scenes[1].beatCount, 1);

    const beatAfter = await prisma.storyBeat.findUnique({ where: { id: beat.id } });
    assert.equal(beatAfter?.sceneId, scene2Id);

    console.log("E2E 6: Scene metadata editing...");
    const patchSceneRes = await req(
      `/api/screenplays/${screenplayId}/scenes/${scene2Id}`,
      {
        method: "PATCH",
        jar: jarA,
        json: {
          actLabel: "Hồi II",
          synopsis: "Minh phát hiện chiếc vali bí mật.",
          notes: "Quay bằng ống kính 35mm.",
        },
      }
    );
    assert.equal(patchSceneRes.status, 200);
    const patchedScenePayload = await patchSceneRes.json();
    const updatedS2 = patchedScenePayload.scenes.find(
      (s: { id: string }) => s.id === scene2Id
    );
    assert.equal(updatedS2.actLabel, "Hồi II");
    assert.equal(updatedS2.synopsis, "Minh phát hiện chiếc vali bí mật.");

    console.log("E2E 7: Sync conflict detection (409) & forceOverwrite...");
    const conflictRes = await req(`/api/screenplays/${screenplayId}/content`, {
      method: "PUT",
      jar: jarA,
      json: {
        elements: [{ id: "only1", type: "action", content: "Should conflict" }],
        expectedUpdatedAt: staleTimestamp,
        forceOverwrite: false,
      },
    });
    assert.equal(conflictRes.status, 409);
    const conflictBody = await conflictRes.json();
    assert.equal(conflictBody.error, "SYNC_CONFLICT");

    // Verify DB was NOT overwritten
    const checkAfterConflict = await req(`/api/screenplays/${screenplayId}`, {
      jar: jarA,
    });
    const afterConflictData = await checkAfterConflict.json();
    assert.equal(afterConflictData.elements.length, elementsPayload.length);

    console.log("E2E 8: Versions, non-destructive restore & compare API...");
    const v2Res = await req(`/api/screenplays/${screenplayId}/versions`, {
      method: "POST",
      jar: jarA,
      json: { label: "Draft 2", notes: "Full 4 scenes", markAsCurrent: true },
    });
    assert.equal(v2Res.status, 201);
    const v2Data = await v2Res.json();
    const v2Id = v2Data.version.id as string;

    // Modify live screenplay to Draft 3 content
    const forceRes = await req(`/api/screenplays/${screenplayId}/content`, {
      method: "PUT",
      jar: jarA,
      json: {
        elements: [
          { id: "new_sh", type: "scene_heading", content: "INT. NEW SCENE - DAY" },
          { id: "new_ac", type: "action", content: "Freshly edited content." },
        ],
        forceOverwrite: true,
      },
    });
    assert.equal(forceRes.status, 200);

    // Compare Draft 2 vs Live
    const cmpRes = await req(
      `/api/screenplays/${screenplayId}/compare?base=${v2Id}&target=current`,
      { jar: jarA }
    );
    assert.equal(cmpRes.status, 200);
    const cmpJson = await cmpRes.json();
    assert.ok(cmpJson.diff.summary.removedElements > 0);
    assert.ok(cmpJson.diff.summary.addedElements > 0);

    // Non-destructive restore back to Draft 2
    const restoreRes = await req(
      `/api/screenplays/${screenplayId}/versions/${v2Id}/restore`,
      { method: "POST", jar: jarA }
    );
    assert.equal(restoreRes.status, 200);
    const restoredData = await restoreRes.json();
    assert.equal(restoredData.elements.length, elementsPayload.length);
    // Verify auto-backup + restored version were preserved (1 initial + Draft 2 + Auto-backup + Restored = 4)
    assert.ok(restoredData.versions.length >= 4);

    console.log("E2E 9: SSR Screenplay Editor page smoke test...");
    const ssrRes = await req(
      `/projects/${project.id}/screenplay/${screenplayId}`,
      { jar: jarA }
    );
    assert.equal(ssrRes.status, 200);

    console.log("ALL PHASE 2 UNIT & E2E ASSERTIONS PASSED!");
  } finally {
    console.log("Cleaning up Phase 2 QA test users...");
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  }
}

async function main() {
  runUnitTests();
  await runIntegrationTests();
}

main().catch((err) => {
  console.error("PHASE 2 QA FAILED:", err);
  process.exit(1);
});
