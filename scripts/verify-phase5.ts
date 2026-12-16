import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { parseFdxToElements } from "../src/lib/io/fdx";
import { parseFountainToElements } from "../src/lib/io/fountain";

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
  opts: {
    method?: string;
    jar?: CookieJar;
    json?: unknown;
    formData?: FormData;
  } = {}
) {
  const headers: Record<string, string> = {};
  if (opts.jar) {
    const c = opts.jar.header();
    if (c) headers["cookie"] = c;
  }
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.formData) {
    body = opts.formData;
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
  const emailA = `qa5-a-${suffix}@example.com`;
  const emailB = `qa5-b-${suffix}@example.com`;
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
          json: { email: emailA, password, displayName: "Writer QA5", uiLanguage: "vi" },
        })
      ).status,
      201
    );
    assert.equal(
      (
        await req("/api/auth/register", {
          method: "POST",
          jar: jarB,
          json: { email: emailB, password, displayName: "Other User", uiLanguage: "en" },
        })
      ).status,
      201
    );

    console.log("2. Seeding rich multi-entity project for Export/Import/Search...");
    const projRes = await req("/api/projects", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Bến Phà Khuya",
        projectType: "tv_series",
        genre: "Tâm lý",
        scriptFormat: "vietnamese_custom",
        logline: "Cuộc hội ngộ bên bến phà cũ.",
      },
    });
    assert.equal(projRes.status, 201);
    const project = (await projRes.json()).project;
    const season1Id = project.seasons[0].id as string;

    // Add Story Bible & StoryElement
    await req(`/api/projects/${project.id}/story-bible`, {
      method: "PATCH",
      jar: jarA,
      json: { worldOverview: "Bến phà miền Tây thập niên 90", mainTheme: "Tha thứ" },
    });
    await req(`/api/projects/${project.id}/story-elements`, {
      method: "POST",
      jar: jarA,
      json: { category: "location", title: "Bến Phà Vàm Cống", summary: "Bối cảnh chính" },
    });

    // Add Character
    const charRes = await req(`/api/projects/${project.id}/characters`, {
      method: "POST",
      jar: jarA,
      json: { name: "Ông Tư", role: "protagonist", occupation: "Người lái phà" },
    });
    const charId = (await charRes.json()).character.id as string;

    // Add Episode (creates Screenplay)
    const epRes = await req(`/api/projects/${project.id}/seasons/${season1Id}/episodes`, {
      method: "POST",
      jar: jarA,
      json: { title: "Chuyến Cuối", storyArc: "Đêm Mưa", mainConflict: "Phà hỏng máy" },
    });
    const epData = await epRes.json();
    const spId = epData.episode.primaryScreenplay.id as string;

    // Save Screenplay elements (Vietnamese + English transitions)
    const scriptElements = [
      { id: "qa5_1", type: "scene_heading", content: "NỘI. BẾN PHÀ CŨ - ĐÊM" },
      { id: "qa5_2", type: "action", content: "Mưa rơi nặng hạt xuống mặt sông tối đen." },
      { id: "qa5_3", type: "character", content: "ÔNG TƯ" },
      { id: "qa5_4", type: "parenthetical", content: "(giọng khàn)" },
      { id: "qa5_5", type: "dialogue", content: "Chuyến phà cuối cùng sắp rời bến rồi." },
      { id: "qa5_6", type: "transition", content: "CUT TO:" },
    ];
    const saveSp = await req(`/api/screenplays/${spId}/content`, {
      method: "PUT",
      jar: jarA,
      json: { elements: scriptElements, forceOverwrite: true },
    });
    assert.equal(saveSp.status, 200);
    const sceneId = (await saveSp.json()).scenes[0].id as string;

    // Add Note with tag, Document, and TimelineEvent
    await req(`/api/projects/${project.id}/notes`, {
      method: "POST",
      jar: jarA,
      json: {
        title: "Tư liệu phà miền Tây",
        content: "Phà chạy dầu diesel thập niên 90",
        characterId: charId,
        sceneId,
        tags: ["phà", "miền tây"],
      },
    });
    await req("/api/documents", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Treatment Tập 1",
        docType: "treatment",
        projectId: project.id,
        content: "Cảnh mở đầu bên bến phà khuya trong cơn mưa lớn.",
      },
    });
    await req(`/api/projects/${project.id}/timeline`, {
      method: "POST",
      jar: jarA,
      json: {
        title: "Chuyến phà năm 1995",
        storyDateLabel: "1995",
        location: "Bến Phà Cũ",
        sceneId,
      },
    });

    console.log("3. Validating PDF export & text extraction...");
    const pdfRes = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "screenplay", format: "pdf", projectId: project.id, screenplayId: spId },
    });
    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");
    const extractedPdf = await extractText(new Uint8Array(pdfBuf), { mergePages: true });
    const pdfText = Array.isArray(extractedPdf.text)
      ? extractedPdf.text.join("\n")
      : String(extractedPdf.text || "");
    assert.ok(pdfText.includes("BẾN PHÀ") || pdfText.includes("BEN PHA"));

    console.log("4. Validating FDX XML export & round-trip parse...");
    const fdxRes = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "screenplay", format: "fdx", projectId: project.id, screenplayId: spId },
    });
    assert.equal(fdxRes.status, 200);
    const fdxText = await fdxRes.text();
    assert.ok(fdxText.includes("<FinalDraft"));
    assert.ok(fdxText.includes('Type="Scene Heading"'));
    const fdxParsed = parseFdxToElements(fdxText);
    assert.equal(fdxParsed.length, 6);
    assert.equal(fdxParsed[0].type, "scene_heading");
    assert.equal(fdxParsed[4].type, "dialogue");

    console.log("5. Validating Fountain export & round-trip parse...");
    const fntRes = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "screenplay", format: "fountain", projectId: project.id, screenplayId: spId },
    });
    assert.equal(fntRes.status, 200);
    const fntText = await fntRes.text();
    const fntParsed = parseFountainToElements(fntText);
    assert.equal(fntParsed.length, 6);
    assert.equal(fntParsed[0].type, "scene_heading");
    assert.equal(fntParsed[2].type, "character");

    console.log("6. Validating DOCX export & Mammoth extraction...");
    const docxRes = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "screenplay", format: "docx", projectId: project.id, screenplayId: spId },
    });
    assert.equal(docxRes.status, 200);
    const docxBuf = Buffer.from(await docxRes.arrayBuffer());
    assert.equal(docxBuf.subarray(0, 2).toString("ascii"), "PK");
    const mammothOut = await mammoth.extractRawText({ buffer: docxBuf });
    assert.ok(mammothOut.value.includes("Chuyến phà cuối cùng"));

    console.log("7. Validating TXT, Story Bible, Characters & Project ZIP archive...");
    const txtRes = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "screenplay", format: "txt", projectId: project.id, screenplayId: spId },
    });
    assert.equal(txtRes.status, 200);
    assert.ok((await txtRes.text()).includes("Chuyến phà cuối cùng"));

    const sbPdf = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "story_bible", format: "pdf", projectId: project.id },
    });
    assert.equal(sbPdf.status, 200);
    assert.equal(Buffer.from(await sbPdf.arrayBuffer()).subarray(0, 5).toString("ascii"), "%PDF-");

    const charDocx = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "characters", format: "docx", projectId: project.id },
    });
    assert.equal(charDocx.status, 200);

    const zipRes = await req("/api/export", {
      method: "POST",
      jar: jarA,
      json: { scope: "project", format: "zip", projectId: project.id },
    });
    assert.equal(zipRes.status, 200);
    const zip = await JSZip.loadAsync(Buffer.from(await zipRes.arrayBuffer()));
    assert.ok(zip.file("project-backup.json"));
    assert.ok(zip.file("story-bible.txt"));
    assert.ok(zip.file("characters.txt"));
    assert.ok(Object.keys(zip.files).some((k) => k.endsWith(".fdx")));
    assert.ok(Object.keys(zip.files).some((k) => k.endsWith(".fountain")));

    console.log("8. Validating Previewed Non-Destructive Import (.fdx, .fountain, .docx, .pdf)...");
    const fdFdx = new FormData();
    fdFdx.append("file", new Blob([fdxText], { type: "application/xml" }), "imported-test.fdx");
    fdFdx.append("projectId", project.id);
    const prevFdx = await req("/api/import/preview", { method: "POST", jar: jarA, formData: fdFdx });
    assert.equal(prevFdx.status, 200);
    const prevFdxJson = await prevFdx.json();
    assert.equal(prevFdxJson.elementCount, 6);

    const commitNew = await req("/api/import/commit", {
      method: "POST",
      jar: jarA,
      json: {
        importJobId: prevFdxJson.importJobId,
        projectId: project.id,
        mode: "new_screenplay",
        screenplayTitle: "Imported FDX Copy",
      },
    });
    assert.equal(commitNew.status, 201);
    const importedSp = (await commitNew.json()).screenplay;
    assert.equal(importedSp.sceneCount, 1);

    // Also test replace_screenplay creates automatic backup version
    const fdFnt = new FormData();
    fdFnt.append("file", new Blob([fntText], { type: "text/plain" }), "replace-test.fountain");
    fdFnt.append("projectId", project.id);
    const prevFnt = await req("/api/import/preview", { method: "POST", jar: jarA, formData: fdFnt });
    const prevFntJson = await prevFnt.json();

    const commitReplace = await req("/api/import/commit", {
      method: "POST",
      jar: jarA,
      json: {
        importJobId: prevFntJson.importJobId,
        projectId: project.id,
        mode: "replace_screenplay",
        targetScreenplayId: importedSp.id,
      },
    });
    assert.equal(commitReplace.status, 201);
    const versAfterReplace = await (
      await req(`/api/screenplays/${importedSp.id}/versions`, { jar: jarA })
    ).json();
    assert.ok(
      versAfterReplace.versions.some((v: { label: string }) =>
        v.label.includes("Auto-backup")
      )
    );

    // PDF & DOCX preview check
    const fdDocx = new FormData();
    fdDocx.append("file", new Blob([new Uint8Array(docxBuf)]), "script.docx");
    const prevDocx = await req("/api/import/preview", { method: "POST", jar: jarA, formData: fdDocx });
    assert.equal(prevDocx.status, 200);
    assert.ok((await prevDocx.json()).elementCount >= 4);

    const fdPdf = new FormData();
    fdPdf.append("file", new Blob([new Uint8Array(pdfBuf)], { type: "application/pdf" }), "script.pdf");
    const prevPdf = await req("/api/import/preview", { method: "POST", jar: jarA, formData: fdPdf });
    assert.equal(prevPdf.status, 200);
    const prevPdfJson = await prevPdf.json();
    assert.equal(prevPdfJson.warning, "PDF_PARTIAL_EXTRACTION");
    assert.ok(prevPdfJson.elementCount >= 1);

    console.log("9. Validating Workspace Backup Export & Non-Destructive Restore...");
    const backupRes = await req("/api/settings/export-account", { jar: jarA });
    assert.equal(backupRes.status, 200);
    const backupJson = await backupRes.json();

    const restoreRes = await req("/api/settings/restore-backup", {
      method: "POST",
      jar: jarA,
      json: { backupJson },
    });
    assert.equal(restoreRes.status, 200);
    const restoredStats = await restoreRes.json();
    assert.equal(restoredStats.restoredProjectsCount, 1);
    assert.equal(restoredStats.restoredDocumentsCount, 1);

    console.log("10. Validating Global Search across entities + filters + User B isolation...");
    const searchAll = await req(`/api/search?q=${encodeURIComponent("phà")}`, { jar: jarA });
    assert.equal(searchAll.status, 200);
    const searchData = await searchAll.json();
    const foundTypes = new Set(searchData.results.map((r: { entityType: string }) => r.entityType));
    assert.ok(foundTypes.has("project"));
    assert.ok(foundTypes.has("dialogue"));
    assert.ok(foundTypes.has("story_bible"));
    assert.ok(foundTypes.has("note"));
    assert.ok(foundTypes.has("document"));
    assert.ok(foundTypes.has("timeline"));

    const searchByTag = await req(`/api/search?tag=${encodeURIComponent("miền tây")}`, { jar: jarA });
    assert.equal(searchByTag.status, 200);
    assert.ok((await searchByTag.json()).results.some((r: { entityType: string }) => r.entityType === "note"));

    const searchUserB = await req(`/api/search?q=${encodeURIComponent("phà")}`, { jar: jarB });
    assert.equal(searchUserB.status, 200);
    assert.equal((await searchUserB.json()).results.length, 0);

    console.log("11. SSR /search smoke test...");
    assert.equal((await req("/search", { jar: jarA })).status, 200);

    console.log("ALL PHASE 5 & 6 QA ASSERTIONS PASSED!");
  } finally {
    console.log("Cleaning up Phase 5 QA test users...");
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("PHASE 5 QA FAILED:", err);
  process.exit(1);
});
