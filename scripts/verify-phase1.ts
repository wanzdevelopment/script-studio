import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3099";
const prisma = new PrismaClient();

// Minimal valid 1x1 transparent PNG
const SAMPLE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

class CookieJar {
  private cookies = new Map<string, string>();

  capture(res: Response) {
    const headers = res.headers as unknown as {
      getSetCookie?: () => string[];
    };
    const rawList =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : res.headers.get("set-cookie")
          ? [res.headers.get("set-cookie") as string]
          : [];

    for (const raw of rawList) {
      const firstPart = raw.split(";")[0];
      if (!firstPart) continue;
      const eqIdx = firstPart.indexOf("=");
      if (eqIdx === -1) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      if (value === "" || raw.toLowerCase().includes("max-age=0")) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }

  header(): string {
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
    redirect?: RequestRedirect;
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
    redirect: opts.redirect || "manual",
  });

  if (opts.jar) {
    opts.jar.capture(res);
  }

  return res;
}

async function main() {
  const suffix = Date.now();
  const emailA = `qa-user-a-${suffix}@example.com`;
  const emailB = `qa-user-b-${suffix}@example.com`;
  const password = "StrongPassword123!";

  try {
    console.log("1. Checking unauthenticated 401 guards...");
    for (const ep of [
      "/api/projects",
      "/api/dashboard",
      "/api/documents",
      "/api/settings",
      "/api/archive",
    ]) {
      const r = await req(ep);
      assert.equal(r.status, 401, `Expected 401 on unauthenticated ${ep}`);
    }

    console.log("2. Checking SSR public pages (/login, /register)...");
    for (const page of ["/login", "/register"]) {
      const r = await req(page);
      assert.equal(r.status, 200, `Expected 200 on ${page}`);
    }

    console.log("3. Registering User A & verifying /api/auth/me...");
    const jarA = new CookieJar();
    const regA = await req("/api/auth/register", {
      method: "POST",
      jar: jarA,
      json: {
        email: emailA,
        password,
        displayName: "Writer Alpha",
        workspaceName: "Alpha Studio",
        uiLanguage: "vi",
      },
    });
    assert.equal(regA.status, 201, "Register User A should return 201");
    const regAData = await regA.json();
    assert.equal(regAData.user.email, emailA);
    assert.equal(regAData.workspace.name, "Alpha Studio");

    const meA = await req("/api/auth/me", { jar: jarA });
    assert.equal(meA.status, 200);
    const meAData = await meA.json();
    assert.equal(meAData.user.displayName, "Writer Alpha");

    console.log("4. Registering User B for ownership isolation tests...");
    const jarB = new CookieJar();
    const regB = await req("/api/auth/register", {
      method: "POST",
      jar: jarB,
      json: {
        email: emailB,
        password,
        displayName: "Writer Beta",
        uiLanguage: "en",
      },
    });
    assert.equal(regB.status, 201);

    console.log("5. Creating projects (minimal + full Vietnamese/Series)...");
    const createMinimal = await req("/api/projects", {
      method: "POST",
      jar: jarA,
      json: { title: "Phim Ngắn Đầu Tay" },
    });
    assert.equal(createMinimal.status, 201);
    const minProj = (await createMinimal.json()).project;
    assert.equal(minProj.title, "Phim Ngắn Đầu Tay");
    assert.equal(minProj.screenplays.length, 1);

    const createSeries = await req("/api/projects", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Sông Hồng Dậy Sóng",
        projectType: "tv_series",
        genre: "Chính kịch",
        writingLanguage: "vi",
        targetMarket: "Việt Nam",
        scriptFormat: "vietnamese_custom",
        shortDescription: "Series 12 tập",
        logline: "Một kỹ sư thủy lợi đối mặt bí mật gia tộc.",
        status: "drafting",
      },
    });
    assert.equal(createSeries.status, 201);
    const seriesProj = (await createSeries.json()).project;
    assert.equal(seriesProj.seasons.length, 1);
    assert.equal(seriesProj.settings.paperSize, "a4");

    console.log("6. Enforcing User B cannot access User A's project...");
    const bGetA = await req(`/api/projects/${seriesProj.id}`, { jar: jarB });
    assert.equal(bGetA.status, 404);
    const bPatchA = await req(`/api/projects/${seriesProj.id}`, {
      method: "PATCH",
      jar: jarB,
      json: { title: "Hijacked" },
    });
    assert.equal(bPatchA.status, 404);
    const bDelA = await req(`/api/projects/${seriesProj.id}`, {
      method: "DELETE",
      jar: jarB,
    });
    assert.equal(bDelA.status, 404);

    console.log("7. Project search, filter, patch, duplicate, archive, restore, trash, permanent delete...");
    const searchRes = await req("/api/projects?q=S%C3%B4ng&status=drafting", {
      jar: jarA,
    });
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.equal(searchJson.projects.length, 1);

    const patchProj = await req(`/api/projects/${minProj.id}`, {
      method: "PATCH",
      jar: jarA,
      json: {
        status: "revising",
        logline: "Updated logline",
        settings: {
          minutesPerPageEstimate: 1.2,
        },
      },
    });
    assert.equal(patchProj.status, 200);
    const patchedData = await patchProj.json();
    assert.equal(patchedData.project.status, "revising");
    assert.equal(patchedData.project.settings.minutesPerPageEstimate, 1.2);

    const dupRes = await req(`/api/projects/${minProj.id}/duplicate`, {
      method: "POST",
      jar: jarA,
    });
    assert.equal(dupRes.status, 201);
    const dupProj = (await dupRes.json()).project;
    assert.ok(dupProj.title.includes(minProj.title));

    // Archive & Restore
    const archRes = await req(`/api/projects/${dupProj.id}/archive`, {
      method: "POST",
      jar: jarA,
    });
    assert.equal(archRes.status, 200);
    const archiveCheck1 = await req("/api/archive", { jar: jarA });
    const archiveData1 = await archiveCheck1.json();
    assert.ok(
      archiveData1.archivedProjects.some((p: { id: string }) => p.id === dupProj.id)
    );

    const restoreArch = await req(`/api/projects/${dupProj.id}/restore`, {
      method: "POST",
      jar: jarA,
    });
    assert.equal(restoreArch.status, 200);

    // Soft-delete -> verify hidden from active list -> restore -> permanent delete
    const softDel = await req(`/api/projects/${dupProj.id}`, {
      method: "DELETE",
      jar: jarA,
    });
    assert.equal(softDel.status, 200);
    const listAfterSoftDel = await req("/api/projects", { jar: jarA });
    const listAfterSoftDelJson = await listAfterSoftDel.json();
    assert.ok(
      !listAfterSoftDelJson.projects.some(
        (p: { id: string }) => p.id === dupProj.id
      )
    );
    const archiveCheck2 = await req("/api/archive", { jar: jarA });
    const archiveData2 = await archiveCheck2.json();
    assert.ok(
      archiveData2.trashedProjects.some((p: { id: string }) => p.id === dupProj.id)
    );

    const permDel = await req(`/api/projects/${dupProj.id}?permanent=true`, {
      method: "DELETE",
      jar: jarA,
    });
    assert.equal(permDel.status, 200);

    console.log("8. Document lifecycle + non-destructive version history...");
    const createDoc = await req("/api/documents", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Treatment Hồi I",
        docType: "treatment",
        projectId: minProj.id,
        content: "Phiên bản đầu tiên.",
      },
    });
    assert.equal(createDoc.status, 201);
    const doc = (await createDoc.json()).document;
    const v1Id = doc.versions[0].id;

    const patchDocV2 = await req(`/api/documents/${doc.id}`, {
      method: "PATCH",
      jar: jarA,
      json: {
        content: "Phiên bản thứ hai đã mở rộng.",
        createVersion: true,
        versionLabel: "Mở rộng cảnh mở đầu",
      },
    });
    assert.equal(patchDocV2.status, 200);
    const docV2 = (await patchDocV2.json()).document;
    assert.equal(docV2.currentRevision, 2);
    assert.equal(docV2.versions.length, 2);

    const restoreV1 = await req(`/api/documents/${doc.id}`, {
      method: "PATCH",
      jar: jarA,
      json: { restoreVersionId: v1Id },
    });
    assert.equal(restoreV1.status, 200);
    const docV3 = (await restoreV1.json()).document;
    assert.equal(docV3.currentRevision, 3);
    assert.equal(docV3.content, "Phiên bản đầu tiên.");
    assert.equal(docV3.versions.length, 3);

    console.log("9. Attachment upload, authenticated read, isolation & deletion...");
    const fd = new FormData();
    fd.append("file", new Blob([SAMPLE_PNG], { type: "image/png" }), "cover.png");
    fd.append("projectId", minProj.id);
    fd.append("documentId", doc.id);

    const uploadRes = await req("/api/attachments", {
      method: "POST",
      jar: jarA,
      formData: fd,
    });
    assert.equal(uploadRes.status, 201);
    const att = (await uploadRes.json()).attachment;

    const unauthAtt = await req(`/api/attachments/${att.id}`);
    assert.equal(unauthAtt.status, 401);

    const userBAtt = await req(`/api/attachments/${att.id}`, { jar: jarB });
    assert.equal(userBAtt.status, 404);

    const userAAtt = await req(`/api/attachments/${att.id}`, { jar: jarA });
    assert.equal(userAAtt.status, 200);
    const downloadedBytes = Buffer.from(await userAAtt.arrayBuffer());
    assert.equal(downloadedBytes.equals(SAMPLE_PNG), true);

    const delAtt = await req(`/api/attachments/${att.id}`, {
      method: "DELETE",
      jar: jarA,
    });
    assert.equal(delAtt.status, 200);

    console.log("10. Dashboard accuracy, Settings persistence & JSON backup export...");
    const dashRes = await req("/api/dashboard", { jar: jarA });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.equal(dash.summary.totalActiveProjects, 2);
    assert.equal(dash.summary.totalDocuments, 1);

    const patchSettings = await req("/api/settings", {
      method: "PATCH",
      jar: jarA,
      json: {
        uiLanguage: "en",
        theme: "dark",
        autosaveIntervalSec: 8,
      },
    });
    assert.equal(patchSettings.status, 200);
    const settingsJson = await patchSettings.json();
    assert.equal(settingsJson.user.uiLanguage, "en");
    assert.equal(settingsJson.user.theme, "dark");

    const backupRes = await req("/api/settings/export-account", { jar: jarA });
    assert.equal(backupRes.status, 200);
    const backup = await backupRes.json();
    assert.equal(backup.projects.length, 2);
    assert.equal(backup.documents.length, 1);

    console.log("11. Authenticated SSR page smoke tests...");
    for (const route of [
      "/dashboard",
      "/projects",
      "/projects/new",
      `/projects/${minProj.id}`,
      "/documents",
      `/documents/${doc.id}`,
      "/archive",
      "/settings",
    ]) {
      const pageRes = await req(route, { jar: jarA });
      assert.equal(pageRes.status, 200, `Expected 200 on ${route}`);
    }

    console.log("ALL PHASE 1 QA ASSERTIONS PASSED!");
  } finally {
    console.log("Cleaning up QA test users...");
    await prisma.user.deleteMany({
      where: {
        email: { in: [emailA, emailB] },
      },
    });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("QA VERIFICATION FAILED:", err);
  process.exit(1);
});
