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
  const emailA = `qa4-a-${suffix}@example.com`;
  const emailB = `qa4-b-${suffix}@example.com`;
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
          json: { email: emailA, password, displayName: "Showrunner A", uiLanguage: "vi" },
        })
      ).status,
      201
    );
    assert.equal(
      (
        await req("/api/auth/register", {
          method: "POST",
          jar: jarB,
          json: { email: emailB, password, displayName: "Showrunner B", uiLanguage: "en" },
        })
      ).status,
      201
    );

    console.log("2. Creating tv_series project & checking default Season 1 + creating Season 2...");
    const projRes = await req("/api/projects", {
      method: "POST",
      jar: jarA,
      json: {
        title: "Hồ Sơ Đêm",
        projectType: "tv_series",
        genre: "Hình sự",
      },
    });
    assert.equal(projRes.status, 201);
    const project = (await projRes.json()).project;
    assert.equal(project.seasons.length, 1);
    const season1Id = project.seasons[0].id as string;

    const s2Res = await req(`/api/projects/${project.id}/seasons`, {
      method: "POST",
      jar: jarA,
      json: {
        title: "Mùa 2: Bóng Tối",
        seasonArc: "Lật tẩy mạng lưới ngầm",
      },
    });
    assert.equal(s2Res.status, 201);
    const season2Id = (await s2Res.json()).season.id as string;

    // Cross-user isolation check
    assert.equal(
      (await req(`/api/projects/${project.id}/seasons`, { jar: jarB })).status,
      404
    );

    console.log("3. Creating project character & 3 episodes with Screenplays...");
    const charRes = await req(`/api/projects/${project.id}/characters`, {
      method: "POST",
      jar: jarA,
      json: { name: "Thanh tra Hùng", role: "protagonist" },
    });
    const charId = (await charRes.json()).character.id as string;

    const epIds: string[] = [];
    let ep1ScreenplayId = "";
    for (let i = 1; i <= 3; i += 1) {
      const epRes = await req(
        `/api/projects/${project.id}/seasons/${season1Id}/episodes`,
        {
          method: "POST",
          jar: jarA,
          json: {
            title: `Tập ${i}`,
            storyArc: i <= 2 ? "Vụ án cảng biển" : "Tuyệt mật",
            mainConflict: `Xung đột tập ${i}`,
            characterFocus: i <= 2 ? [charId] : [],
            status: "drafting",
          },
        }
      );
      assert.equal(epRes.status, 201);
      const epData = await epRes.json();
      epIds.push(epData.episode.id);
      assert.ok(epData.episode.primaryScreenplay.id);
      if (i === 1) ep1ScreenplayId = epData.episode.primaryScreenplay.id;
    }

    console.log("4. Writing content into Ep 1 screenplay + adding episode Beat, Timeline & Note...");
    const spSave = await req(`/api/screenplays/${ep1ScreenplayId}/content`, {
      method: "PUT",
      jar: jarA,
      json: {
        elements: [
          { id: "ep1_sh", type: "scene_heading", content: "NỘI. BẾN CẢNG - ĐÊM" },
          { id: "ep1_ac", type: "action", content: "Thanh tra Hùng kiểm tra container." },
        ],
        forceOverwrite: true,
      },
    });
    assert.equal(spSave.status, 200);

    await req(`/api/projects/${project.id}/beats`, {
      method: "POST",
      jar: jarA,
      json: { title: "Ep 1 Cold Open", episodeId: epIds[0] },
    });
    await req(`/api/projects/${project.id}/timeline`, {
      method: "POST",
      jar: jarA,
      json: { title: "Ep 1 Discovery", episodeId: epIds[0] },
    });
    await req(`/api/projects/${project.id}/notes`, {
      method: "POST",
      jar: jarA,
      json: { title: "Ep 1 Research", content: "Chi tiết cảng Hải Phòng", episodeId: epIds[0] },
    });

    console.log("5. Reordering episodes [ep3, ep1, ep2] & verifying zero data loss...");
    const reorderRes = await req(
      `/api/projects/${project.id}/seasons/${season1Id}/episodes/reorder`,
      {
        method: "POST",
        jar: jarA,
        json: { orderedEpisodeIds: [epIds[2], epIds[0], epIds[1]], renumber: true },
      }
    );
    assert.equal(reorderRes.status, 200);
    const reorderedEps = (await reorderRes.json()).episodes;
    assert.equal(reorderedEps[0].id, epIds[2]);
    assert.equal(reorderedEps[0].episodeNumber, 1);
    assert.equal(reorderedEps[1].id, epIds[0]);
    assert.equal(reorderedEps[1].episodeNumber, 2);

    // Check Ep 1 workspace still has its screenplay, beat, timeline, and note intact
    const ep1Detail = await (
      await req(`/api/projects/${project.id}/episodes/${epIds[0]}`, { jar: jarA })
    ).json();
    assert.equal(ep1Detail.episode.screenplays[0].id, ep1ScreenplayId);
    assert.equal(ep1Detail.episode.screenplays[0].wordCount > 0, true);
    assert.equal(ep1Detail.episode.beats.length, 1);
    assert.equal(ep1Detail.episode.timelineEvents.length, 1);
    assert.equal(ep1Detail.episode.notesRel.length, 1);

    console.log("6. Moving Ep 2 to Season 2 & verifying continuity payload...");
    const moveRes = await req(`/api/projects/${project.id}/episodes/${epIds[1]}`, {
      method: "PATCH",
      jar: jarA,
      json: { seasonId: season2Id },
    });
    assert.equal(moveRes.status, 200);

    const seasonsCheck = await (
      await req(`/api/projects/${project.id}/seasons`, { jar: jarA })
    ).json();
    assert.equal(seasonsCheck.seasons[0].episodes.length, 2);
    assert.equal(seasonsCheck.seasons[1].episodes.length, 1);
    assert.equal(seasonsCheck.seasons[1].episodes[0].id, epIds[1]);

    console.log("7. SSR Smoke Tests (/projects/[id]/series & /episodes/[epId])...");
    assert.equal(
      (await req(`/projects/${project.id}/series`, { jar: jarA })).status,
      200
    );
    assert.equal(
      (
        await req(`/projects/${project.id}/series/episodes/${epIds[0]}`, {
          jar: jarA,
        })
      ).status,
      200
    );

    console.log("ALL PHASE 4 QA ASSERTIONS PASSED!");
  } finally {
    console.log("Cleaning up Phase 4 QA test users...");
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("PHASE 4 QA FAILED:", err);
  process.exit(1);
});
