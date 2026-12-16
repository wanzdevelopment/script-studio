import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { exportScreenplayToDocx } from "../src/lib/io/docx";
import { exportScreenplayToFdx, parseFdxToElements } from "../src/lib/io/fdx";
import { exportScreenplayToPdf } from "../src/lib/io/pdf";
import {
  buildSceneHeading,
  detectElementTypeFromText,
  getLineHeightPt,
  getNextElementOnEnter,
  getScreenplayFontStack,
} from "../src/lib/screenplay/formatting";
import { paginateScreenplay } from "../src/lib/screenplay/pagination";
import { resolveScreenplaySettings } from "../src/lib/screenplay/server";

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

async function runUnitChecks() {
  console.log("Unit 1: Screenplay fonts & Vietnamese diacritic stack resolution...");
  const vnStack = getScreenplayFontStack("courier_prime", {
    text: "NỘI. BẾN PHÀ KHUYA - ĐÊM",
  });
  assert.ok(vnStack.startsWith('"Courier New"'));
  assert.ok(!vnStack.includes("--font-courier-prime"));

  const enStack = getScreenplayFontStack("courier_prime", {
    text: "INT. COFFEE SHOP - NIGHT",
  });
  assert.ok(enStack.includes("--font-courier-prime"));

  assert.ok(getScreenplayFontStack("ibm_plex_mono").includes("--font-screenplay-mono"));
  assert.ok(getScreenplayFontStack("inter").includes("--font-sans"));
  assert.ok(getScreenplayFontStack("times_new_roman").includes("Times New Roman"));

  console.log("Unit 2: Formatting detection, enter-on-empty, and buildSceneHeading...");
  assert.equal(detectElementTypeFromText("action", "Int.al"), null);
  assert.equal(detectElementTypeFromText("action", "INT. CAFE"), "scene_heading");
  assert.equal(detectElementTypeFromText("action", "NỘI. PHÀ"), "scene_heading");
  assert.equal(detectElementTypeFromText("action", "cut to:"), "transition");
  assert.equal(detectElementTypeFromText("action", "cắt sang:"), "transition");
  assert.equal(getNextElementOnEnter("dialogue", true), "action");
  assert.equal(getNextElementOnEnter("parenthetical", true), "action");
  assert.equal(getNextElementOnEnter("character", true), "action");
  assert.equal(buildSceneHeading("NỘI.", "BẾN PHÀ", "ĐÊM"), "NỘI. BẾN PHÀ - ĐÊM");

  console.log("Unit 3: Pagination manual scene numbering & unified line height...");
  const manualSettings = resolveScreenplaySettings("vietnamese_custom", {
    paperSize: "a4",
    fontFamily: "courier_new",
    fontSizePt: 12,
    lineHeight: 1.15,
    marginsJson: JSON.stringify({ topIn: 1, bottomIn: 1, leftIn: 1.25, rightIn: 0.9 }),
    sceneNumberingRule: "manual",
    headingStyleRule: "bold_uppercase",
    vietnameseFormatConfigJson: "{}",
    minutesPerPageEstimate: 1,
  });
  assert.ok(getLineHeightPt(manualSettings) > 15);
  const paged = paginateScreenplay(
    [
      { id: "e1", type: "scene_heading", content: "NỘI. PHÀ - ĐÊM", sortOrder: 0, sceneId: "sc1" },
      { id: "e2", type: "action", content: "Sương mù dày đặc.", sortOrder: 1, sceneId: "sc1" },
    ],
    manualSettings,
    { sc1: "12A" }
  );
  assert.equal(paged.pages[0].elements[0].sceneNumberDisplay, "12A");

  console.log("Unit 4: PDF/DOCX/FDX exports (Vietnamese, long token wrap, multi-line, director_note)...");
  const sampleEls = [
    { id: "1", type: "scene_heading" as const, content: "NỘI. BẾN PHÀ - ĐÊM", sortOrder: 0, sceneId: "s1" },
    {
      id: "2",
      type: "action" as const,
      content: "Dòng một.\nDòng hai.\nhttps://example.com/" + "a".repeat(120),
      sortOrder: 1,
      sceneId: "s1",
    },
    { id: "3", type: "director_note" as const, content: "Lưu ý ánh sáng xanh lạnh", sortOrder: 2, sceneId: "s1" },
  ];

  for (const ff of ["courier_new", "times_new_roman", "inter"] as const) {
    const pdfBytes = await exportScreenplayToPdf({
      title: "Kiểm Tra Định Dạng",
      author: "Biên Kịch",
      elements: sampleEls,
      settings: { ...manualSettings, fontFamily: ff },
    });
    assert.ok(pdfBytes.byteLength > 500);
    const extracted = await extractText(new Uint8Array(pdfBytes), { mergePages: true });
    const txt = Array.isArray(extracted.text) ? extracted.text.join("\n") : String(extracted.text);
    assert.ok(txt.includes("BẾN PHÀ") || txt.includes("BEN PHA"));
  }

  const docxBuf = await exportScreenplayToDocx({
    title: "Test Docx",
    author: "Writer",
    elements: sampleEls,
    settings: { ...manualSettings, fontFamily: "times_new_roman" },
  });
  const docxParsed = await mammoth.extractRawText({ buffer: docxBuf });
  assert.ok(docxParsed.value.includes("Dòng một."));
  assert.ok(docxParsed.value.includes("Dòng hai."));

  const fdxXml = exportScreenplayToFdx({ title: "FDX Test", elements: sampleEls });
  const roundTripped = parseFdxToElements(fdxXml);
  assert.equal(roundTripped.find((x) => x.content.includes("Lưu ý"))?.type, "director_note");
}

async function runLiveApiChecks() {
  const suffix = Date.now();
  const emailA = `audit-a-${suffix}@example.com`;
  const emailB = `audit-b-${suffix}@example.com`;
  const password = "StrongPassword123!";

  try {
    console.log("E2E 1: Register User A (with custom defaultFont/Paper) & User B...");
    const jarA = new CookieJar();
    const jarB = new CookieJar();
    assert.equal(
      (
        await req("/api/auth/register", {
          method: "POST",
          jar: jarA,
          json: { email: emailA, password, displayName: "Audit A", uiLanguage: "vi" },
        })
      ).status,
      201
    );
    assert.equal(
      (
        await req("/api/auth/register", {
          method: "POST",
          jar: jarB,
          json: { email: emailB, password, displayName: "Audit B", uiLanguage: "en" },
        })
      ).status,
      201
    );

    assert.equal(
      (
        await req("/api/settings", {
          method: "PATCH",
          jar: jarA,
          json: { defaultFont: "ibm_plex_mono", defaultPaperSize: "a4" },
        })
      ).status,
      200
    );

    const projRes = await req("/api/projects", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Chuyến Tàu Đêm",
        projectType: "tv_series",
        scriptFormat: "vietnamese_custom",
        logline: "Hành trình trên chuyến tàu cuối.",
      },
    });
    assert.equal(projRes.status, 201);
    const project = (await projRes.json()).project;
    assert.equal(project.settings.fontFamily, "ibm_plex_mono");
    assert.equal(project.settings.paperSize, "a4");
    const season1Id = project.seasons[0].id as string;

    // Seed StoryBible, Episode, Screenplay, Character, Beat, Timeline, Note
    await req(`/api/projects/${project.id}/story-bible`, {
      method: "PATCH",
      jar: jarA,
      json: { nonNegotiableCanon: "Không ai được phép rời khỏi toa số 4 trước bình minh." },
    });

    const epRes = await req(`/api/projects/${project.id}/seasons/${season1Id}/episodes`, {
      method: "POST",
      jar: jarA,
      json: { title: "Tập 1: Ga Khởi Hành", logline: "Tàu rời bến lúc nửa đêm." },
    });
    assert.equal(epRes.status, 201);
    const epData = await epRes.json();
    const epId = epData.episode.id as string;
    const sp1Id = epData.episode.primaryScreenplay.id as string;

    const sp2Res = await req(`/api/projects/${project.id}/screenplays`, {
      method: "POST",
      jar: jarA,
      json: { title: "Kịch bản Phụ" },
    });
    assert.equal(sp2Res.status, 201);
    const sp2Id = (await sp2Res.json()).screenplay.id as string;

    const fixedSharedId = `el_collision_${suffix}`;
    const saveSp1 = await req(`/api/screenplays/${sp1Id}/content`, {
      method: "PUT",
      jar: jarA,
      json: {
        elements: [
          { id: fixedSharedId, type: "scene_heading", content: "NỘI. BẾN PHÀ - ĐÊM" },
          { id: `el_act_${suffix}`, type: "action", content: "Mưa rơi nặng hạt bên bến phà cũ." },
          { id: `el_char_${suffix}`, type: "character", content: "MINH" },
          { id: `el_dlg_${suffix}`, type: "dialogue", content: "Đừng lên chuyến phà đêm nay." },
        ],
      },
    });
    assert.equal(saveSp1.status, 200);
    const sp1Payload = await saveSp1.json();
    const scene1Id = sp1Payload.scenes[0].id as string;

    console.log("E2E 2: PK Collision / Cross-screenplay ID Injection protection...");
    const saveSp2 = await req(`/api/screenplays/${sp2Id}/content`, {
      method: "PUT",
      jar: jarA,
      json: {
        elements: [
          // Intentionally send fixedSharedId already owned by sp1 AND a duplicate inside sp2
          { id: fixedSharedId, type: "scene_heading", content: "EXT. STATION - DAY" },
          { id: fixedSharedId, type: "action", content: "Second line reusing same ID" },
        ],
      },
    });
    assert.equal(saveSp2.status, 200);
    const sp2Payload = await saveSp2.json();
    assert.equal(sp2Payload.elements.length, 2);
    assert.ok(sp2Payload.idRemap && sp2Payload.idRemap[fixedSharedId]);
    assert.notEqual(sp2Payload.elements[0].id, fixedSharedId);
    assert.notEqual(sp2Payload.elements[1].id, fixedSharedId);
    assert.notEqual(sp2Payload.elements[0].id, sp2Payload.elements[1].id);

    console.log("E2E 3: SceneInspector metadata PATCH updates Scene.heading & scene_heading ScriptElement...");
    const patchSceneRes = await req(`/api/screenplays/${sp1Id}/scenes/${scene1Id}`, {
      method: "PATCH",
      jar: jarA,
      json: {
        intExt: "NGOẠI.",
        location: "CẦU BẾN PHÀ",
        timeOfDay: "BÌNH MINH",
        synopsis: "Cảnh mở màn mới",
      },
    });
    assert.equal(patchSceneRes.status, 200);
    const patchedSp1 = await patchSceneRes.json();
    assert.equal(patchedSp1.scenes[0].heading, "NGOẠI. CẦU BẾN PHÀ - BÌNH MINH");
    assert.equal(patchedSp1.elements[0].content, "NGOẠI. CẦU BẾN PHÀ - BÌNH MINH");

    console.log("E2E 4: Unicode Vietnamese case-insensitive search + StoryBible scalar search...");
    const searchVn = await req("/api/search?q=" + encodeURIComponent("đêm"), { jar: jarA });
    assert.equal(searchVn.status, 200);
    const vnHits = (await searchVn.json()).results as Array<{ entityType: string; snippet: string }>;
    assert.ok(vnHits.length > 0, "Expected Vietnamese case-insensitive hits for 'đêm'");

    const searchBible = await req("/api/search?q=" + encodeURIComponent("toa số 4"), { jar: jarA });
    assert.equal(searchBible.status, 200);
    const bibleHits = (await searchBible.json()).results as Array<{ entityType: string }>;
    assert.ok(bibleHits.some((r) => r.entityType === "story_bible"));

    console.log("E2E 5: Cross-workspace FK IDOR rejection...");
    const charRes = await req(`/api/projects/${project.id}/characters`, {
      method: "POST",
      jar: jarA,
      json: { name: "Minh", role: "protagonist" },
    });
    assert.equal(charRes.status, 201);
    const charId = (await charRes.json()).character.id as string;

    const projBRes = await req("/api/projects", {
      method: "POST",
      jar: jarB,
      json: { title: "User B Project", projectType: "feature_film" },
    });
    const projBId = (await projBRes.json()).project.id as string;

    const badBeatRes = await req(`/api/projects/${projBId}/beats`, {
      method: "POST",
      jar: jarB,
      json: { title: "IDOR Beat", sceneId: scene1Id },
    });
    assert.equal(badBeatRes.status, 404);

    const badNoteRes = await req(`/api/projects/${projBId}/notes`, {
      method: "POST",
      jar: jarB,
      json: { title: "IDOR Note", characterId: charId },
    });
    assert.equal(badNoteRes.status, 404);

    console.log("E2E 6: Complete Relational Deep Project Duplicate...");
    await req(`/api/projects/${project.id}/beats`, {
      method: "POST",
      jar: jarA,
      json: { title: "Opening Beat", sceneId: scene1Id, episodeId: epId, characterIds: [charId] },
    });
    await req(`/api/projects/${project.id}/timeline`, {
      method: "POST",
      jar: jarA,
      json: { title: "Departure Event", sceneId: scene1Id, episodeId: epId, characterIds: [charId] },
    });
    await req(`/api/projects/${project.id}/notes`, {
      method: "POST",
      jar: jarA,
      json: { title: "Director Note", content: "Check lighting", sceneId: scene1Id, characterId: charId },
    });

    const dupRes = await req(`/api/projects/${project.id}/duplicate`, {
      method: "POST",
      jar: jarA,
    });
    assert.equal(dupRes.status, 201);
    const dupProj = (await dupRes.json()).project;
    assert.ok(dupProj.seasons.length >= 1);
    assert.ok(dupProj.screenplays.length >= 2);

    const dupSpEls = await prisma.scriptElement.count({
      where: { screenplayId: { in: dupProj.screenplays.map((s: { id: string }) => s.id) } },
    });
    assert.ok(dupSpEls >= 6, "Expected cloned screenplay elements");
    const dupBeats = await prisma.storyBeat.count({ where: { projectId: dupProj.id } });
    assert.equal(dupBeats, 1);
    const dupNotes = await prisma.note.count({ where: { projectId: dupProj.id } });
    assert.equal(dupNotes, 1);

    console.log("E2E 7: Complete Account Backup Export & Full Restore...");
    const backupRes = await req("/api/settings/export-account", { jar: jarA });
    assert.equal(backupRes.status, 200);
    const backupJson = await backupRes.json();

    const restoreRes = await req("/api/settings/restore-backup", {
      method: "POST",
      jar: jarB,
      json: { backupJson },
    });
    assert.equal(restoreRes.status, 200);
    const restoreStats = await restoreRes.json();
    assert.ok(restoreStats.restoredProjectsCount >= 2);
    assert.ok(restoreStats.restoredCharactersCount >= 1);
    assert.ok(restoreStats.restoredNotesCount >= 1);

    console.log("E2E 8: Season Soft-Delete hides child Episodes & Screenplays from search...");
    const delSeasonRes = await req(`/api/projects/${project.id}/seasons/${season1Id}`, {
      method: "DELETE",
      jar: jarA,
    });
    assert.equal(delSeasonRes.status, 200);
    const epSearchAfterDel = await req(
      "/api/search?types=episode&q=" + encodeURIComponent("Ga Khởi Hành"),
      { jar: jarA }
    );
    assert.equal(epSearchAfterDel.status, 200);
    const epHitsAfter = (await epSearchAfterDel.json()).results as Array<{ id: string }>;
    assert.equal(epHitsAfter.some((r) => r.id === epId), false);

    console.log("ALL AUDIT FIX VERIFICATIONS PASSED SUCCESSFULLY!");
  } finally {
    await prisma.user.deleteMany({
      where: { email: { in: [emailA, emailB] } },
    });
    await prisma.$disconnect();
  }
}

async function main() {
  await runUnitChecks();
  await runLiveApiChecks();
}

main().catch((err) => {
  console.error("AUDIT VERIFICATION FAILED:", err);
  process.exit(1);
});
