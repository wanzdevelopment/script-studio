import { apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export interface GlobalSearchResult {
  id: string;
  entityType:
    | "project"
    | "screenplay"
    | "scene"
    | "character"
    | "dialogue"
    | "story_bible"
    | "note"
    | "document"
    | "episode"
    | "timeline";
  title: string;
  snippet: string;
  projectId: string | null;
  projectTitle: string | null;
  updatedAt: string;
  href: string;
}

/**
 * Unicode-aware case-insensitive substring check (handles Vietnamese diacritics
 * such as "đêm" vs "ĐÊM" and "phà" vs "PHÀ", which SQLite LIKE misses).
 */
function includesCI(
  haystack: string | null | undefined,
  needle: string
): boolean {
  if (!needle) return true;
  if (!haystack) return false;
  return haystack
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .includes(needle.normalize("NFC").toLocaleLowerCase("vi"));
}

function parseValidDateFilter(
  fromRaw: string,
  toRaw: string
): { gte?: Date; lte?: Date } | undefined {
  const fromDate = fromRaw ? new Date(fromRaw) : null;
  const toDate = toRaw ? new Date(`${toRaw}T23:59:59.999Z`) : null;
  const validFrom =
    fromDate && !Number.isNaN(fromDate.getTime()) ? fromDate : undefined;
  const validTo =
    toDate && !Number.isNaN(toDate.getTime()) ? toDate : undefined;
  if (!validFrom && !validTo) return undefined;
  return {
    ...(validFrom ? { gte: validFrom } : {}),
    ...(validTo ? { lte: validTo } : {}),
  };
}

export async function GET(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const { searchParams } = new URL(request.url);

    const q = (searchParams.get("q") || "").trim();
    const typesParam = (searchParams.get("types") || "").trim();
    const projectId = (searchParams.get("projectId") || "").trim();
    const tag = (searchParams.get("tag") || "").trim();
    const character = (searchParams.get("character") || "").trim();
    const location = (searchParams.get("location") || "").trim();
    const dateFromRaw = searchParams.get("dateFrom") || "";
    const dateToRaw = searchParams.get("dateTo") || "";

    const activeTypes = new Set(
      typesParam ? typesParam.split(",").map((s) => s.trim()) : []
    );
    const wantsType = (t: GlobalSearchResult["entityType"]) =>
      activeTypes.size === 0 || activeTypes.has(t);

    const dateFilter = parseValidDateFilter(dateFromRaw, dateToRaw);

    // Optional tag entity id lookup (Unicode CI)
    let taggedNoteIds: Set<string> | null = null;
    if (tag) {
      const workspaceTags = await prisma.tag.findMany({
        where: { workspaceId: workspace.id },
        include: { relations: true },
      });
      const matchingTagIds = workspaceTags.filter((t) =>
        includesCI(t.name, tag)
      );
      taggedNoteIds = new Set(
        matchingTagIds.flatMap((t) =>
          t.relations
            .filter((r) => r.entityType === "note")
            .map((r) => r.entityId)
        )
      );
    }

    const results: GlobalSearchResult[] = [];
    const projScope = projectId && projectId !== "all" ? { id: projectId } : {};
    const projFkScope =
      projectId && projectId !== "all" ? { projectId } : {};

    // 1. Projects
    if (wantsType("project") && !character && !location && !tag) {
      const projects = await prisma.project.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          ...projScope,
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        orderBy: { updatedAt: "desc" },
        take: 150,
      });
      for (const p of projects) {
        if (
          q &&
          !includesCI(p.title, q) &&
          !includesCI(p.genre, q) &&
          !includesCI(p.logline, q) &&
          !includesCI(p.shortDescription, q)
        ) {
          continue;
        }
        results.push({
          id: p.id,
          entityType: "project",
          title: p.title,
          snippet: p.logline || p.shortDescription || p.genre,
          projectId: p.id,
          projectTitle: p.title,
          updatedAt: p.updatedAt.toISOString(),
          href: `/projects/${p.id}`,
        });
        if (results.filter((r) => r.entityType === "project").length >= 15) break;
      }
    }

    // 2. Screenplays
    if (wantsType("screenplay") && !character && !location && !tag) {
      const sps = await prisma.screenplay.findMany({
        where: {
          deletedAt: null,
          project: { workspaceId: workspace.id, deletedAt: null, ...projScope },
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        include: { project: { select: { id: true, title: true } } },
        orderBy: { updatedAt: "desc" },
        take: 150,
      });
      let spCount = 0;
      for (const sp of sps) {
        if (q && !includesCI(sp.title, q)) continue;
        results.push({
          id: sp.id,
          entityType: "screenplay",
          title: sp.title,
          snippet: `${sp.pageCount} pages · ${sp.sceneCount} scenes · ${sp.wordCount} words`,
          projectId: sp.project.id,
          projectTitle: sp.project.title,
          updatedAt: sp.updatedAt.toISOString(),
          href: `/projects/${sp.project.id}/screenplay/${sp.id}`,
        });
        spCount += 1;
        if (spCount >= 15) break;
      }
    }

    // 3. Scenes
    if (wantsType("scene") && !tag) {
      const scenes = await prisma.scene.findMany({
        where: {
          deletedAt: null,
          screenplay: {
            deletedAt: null,
            project: { workspaceId: workspace.id, deletedAt: null, ...projScope },
          },
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        include: {
          characters: { include: { character: { select: { name: true } } } },
          elements: {
            where: { type: "character" },
            select: { content: true },
          },
          screenplay: {
            select: {
              id: true,
              project: { select: { id: true, title: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 300,
      });
      let sceneHits = 0;
      for (const sc of scenes) {
        if (location && !includesCI(sc.location, location)) continue;
        if (character) {
          const matchesDbChar = sc.characters.some((c) =>
            includesCI(c.character.name, character)
          );
          const matchesCue = sc.elements.some((el) =>
            includesCI(el.content, character)
          );
          if (!matchesDbChar && !matchesCue) continue;
        }
        if (
          q &&
          !includesCI(sc.heading, q) &&
          !includesCI(sc.location, q) &&
          !includesCI(sc.synopsis, q) &&
          !includesCI(sc.notes, q)
        ) {
          continue;
        }
        results.push({
          id: sc.id,
          entityType: "scene",
          title: `#${sc.sceneNumber} ${sc.heading || sc.location}`,
          snippet: sc.synopsis || sc.notes || sc.location,
          projectId: sc.screenplay.project.id,
          projectTitle: sc.screenplay.project.title,
          updatedAt: sc.updatedAt.toISOString(),
          href: `/projects/${sc.screenplay.project.id}/screenplay/${sc.screenplay.id}`,
        });
        sceneHits += 1;
        if (sceneHits >= 20) break;
      }
    }

    // 4. Dialogue
    if (wantsType("dialogue") && !tag && (q || character || location)) {
      const dialogues = await prisma.scriptElement.findMany({
        where: {
          type: "dialogue",
          OR: [{ sceneId: null }, { scene: { deletedAt: null } }],
          screenplay: {
            deletedAt: null,
            project: { workspaceId: workspace.id, deletedAt: null, ...projScope },
          },
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        include: {
          scene: {
            select: {
              sceneNumber: true,
              heading: true,
              location: true,
              characters: {
                include: { character: { select: { name: true } } },
              },
              elements: {
                where: { type: "character" },
                select: { content: true },
              },
            },
          },
          screenplay: {
            select: {
              id: true,
              title: true,
              project: { select: { id: true, title: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
        take: 400,
      });
      let dlgHits = 0;
      for (const d of dialogues) {
        if (location && (!d.scene || !includesCI(d.scene.location, location))) {
          continue;
        }
        if (character) {
          if (!d.scene) continue;
          const matchesDbChar = d.scene.characters.some((c) =>
            includesCI(c.character.name, character)
          );
          const matchesCue = d.scene.elements.some((el) =>
            includesCI(el.content, character)
          );
          if (!matchesDbChar && !matchesCue) continue;
        }
        if (q && !includesCI(d.content, q)) continue;
        results.push({
          id: d.id,
          entityType: "dialogue",
          title: d.scene
            ? `${d.screenplay.title} · #${d.scene.sceneNumber} ${d.scene.heading}`
            : d.screenplay.title,
          snippet: d.content,
          projectId: d.screenplay.project.id,
          projectTitle: d.screenplay.project.title,
          updatedAt: d.updatedAt.toISOString(),
          href: `/projects/${d.screenplay.project.id}/screenplay/${d.screenplay.id}`,
        });
        dlgHits += 1;
        if (dlgHits >= 25) break;
      }
    }

    // 5. Characters
    if (wantsType("character") && !location && !tag) {
      const chars = await prisma.character.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          ...(projectId && projectId !== "all"
            ? {
                OR: [
                  { projectId },
                  { projectAppearances: { some: { projectId } } },
                ],
              }
            : {}),
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        include: { project: { select: { id: true, title: true } } },
        orderBy: { updatedAt: "desc" },
        take: 200,
      });
      let charHits = 0;
      for (const ch of chars) {
        if (character && !includesCI(ch.name, character)) continue;
        if (
          q &&
          !includesCI(ch.name, q) &&
          !includesCI(ch.nickname, q) &&
          !includesCI(ch.occupation, q) &&
          !includesCI(ch.role, q) &&
          !includesCI(ch.psychologicalProfileJson, q) &&
          !includesCI(ch.developmentProfileJson, q)
        ) {
          continue;
        }
        const pid = ch.project?.id ?? null;
        results.push({
          id: ch.id,
          entityType: "character",
          title: ch.name,
          snippet: [ch.role, ch.occupation].filter(Boolean).join(" · "),
          projectId: pid,
          projectTitle: ch.project?.title ?? null,
          updatedAt: ch.updatedAt.toISOString(),
          href: pid ? `/projects/${pid}/story?tab=characters` : "/projects",
        });
        charHits += 1;
        if (charHits >= 20) break;
      }
    }

    // 6. Story Bible & Story Elements
    if (wantsType("story_bible") && !character && !tag) {
      const [bibles, els] = await Promise.all([
        prisma.storyBible.findMany({
          where: {
            project: {
              workspaceId: workspace.id,
              deletedAt: null,
              ...projScope,
            },
            ...(dateFilter ? { updatedAt: dateFilter } : {}),
          },
          include: { project: { select: { id: true, title: true } } },
          orderBy: { updatedAt: "desc" },
          take: 50,
        }),
        prisma.storyElement.findMany({
          where: {
            deletedAt: null,
            project: {
              workspaceId: workspace.id,
              deletedAt: null,
              ...projScope,
            },
            ...(dateFilter ? { updatedAt: dateFilter } : {}),
          },
          include: { project: { select: { id: true, title: true } } },
          orderBy: { updatedAt: "desc" },
          take: 200,
        }),
      ]);

      for (const sb of bibles) {
        if (location && !includesCI(sb.spatialSetting, location)) continue;
        const fields = [
          sb.worldOverview,
          sb.spatialSetting,
          sb.temporalSetting,
          sb.history,
          sb.worldRules,
          sb.culture,
          sb.society,
          sb.politics,
          sb.scienceTech,
          sb.specialLaws,
          sb.mainTheme,
          sb.subThemes,
          sb.message,
          sb.ideologicalConflict,
          sb.storyRules,
          sb.powerLimits,
          sb.supernaturalLaws,
          sb.specialConditions,
          sb.nonNegotiableCanon,
          sb.customSectionsJson,
        ];
        const matchedField = q ? fields.find((f) => includesCI(f, q)) : fields.find((f) => f.trim());
        if (q && !matchedField) continue;
        if (!matchedField) continue;
        results.push({
          id: sb.id,
          entityType: "story_bible",
          title: `${sb.project.title} — Story Bible`,
          snippet: matchedField.slice(0, 160),
          projectId: sb.project.id,
          projectTitle: sb.project.title,
          updatedAt: sb.updatedAt.toISOString(),
          href: `/projects/${sb.project.id}/story?tab=bible`,
        });
      }

      let sbHits = 0;
      for (const el of els) {
        if (location && !includesCI(el.title, location)) continue;
        if (
          q &&
          !includesCI(el.title, q) &&
          !includesCI(el.summary, q) &&
          !includesCI(el.content, q)
        ) {
          continue;
        }
        results.push({
          id: el.id,
          entityType: "story_bible",
          title: el.title,
          snippet: el.summary || el.content.slice(0, 140),
          projectId: el.project.id,
          projectTitle: el.project.title,
          updatedAt: el.updatedAt.toISOString(),
          href: `/projects/${el.project.id}/story?tab=bible`,
        });
        sbHits += 1;
        if (sbHits >= 15) break;
      }
    }

    // 7. Notes
    if (wantsType("note")) {
      const notes = await prisma.note.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          ...projFkScope,
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
          ...(taggedNoteIds
            ? { id: { in: Array.from(taggedNoteIds) } }
            : {}),
        },
        include: {
          project: { select: { id: true, title: true } },
          character: { select: { name: true } },
          scene: { select: { location: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
      });
      let noteHits = 0;
      for (const n of notes) {
        if (character && !includesCI(n.character?.name, character)) continue;
        if (location && !includesCI(n.scene?.location, location)) continue;
        if (
          q &&
          !includesCI(n.title, q) &&
          !includesCI(n.content, q) &&
          !includesCI(n.sourceCitation, q) &&
          !includesCI(n.chapterOrAct, q)
        ) {
          continue;
        }
        results.push({
          id: n.id,
          entityType: "note",
          title: n.title,
          snippet: n.content.slice(0, 160) || n.sourceCitation,
          projectId: n.project?.id ?? null,
          projectTitle: n.project?.title ?? null,
          updatedAt: n.updatedAt.toISOString(),
          href: n.project
            ? `/projects/${n.project.id}/story?tab=notes`
            : "/projects",
        });
        noteHits += 1;
        if (noteHits >= 20) break;
      }
    }

    // 8. Documents
    if (wantsType("document") && !character && !location && !tag) {
      const docs = await prisma.document.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          ...projFkScope,
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        include: { project: { select: { id: true, title: true } } },
        orderBy: { updatedAt: "desc" },
        take: 200,
      });
      let docHits = 0;
      for (const d of docs) {
        if (q && !includesCI(d.title, q) && !includesCI(d.content, q)) continue;
        results.push({
          id: d.id,
          entityType: "document",
          title: d.title,
          snippet: d.content.slice(0, 160),
          projectId: d.project?.id ?? null,
          projectTitle: d.project?.title ?? null,
          updatedAt: d.updatedAt.toISOString(),
          href: `/documents/${d.id}`,
        });
        docHits += 1;
        if (docHits >= 20) break;
      }
    }

    // 9. Episodes (exclude soft-deleted parent Seasons)
    if (wantsType("episode") && !character && !location && !tag) {
      const eps = await prisma.episode.findMany({
        where: {
          deletedAt: null,
          season: { deletedAt: null },
          project: { workspaceId: workspace.id, deletedAt: null, ...projScope },
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        include: { project: { select: { id: true, title: true } } },
        orderBy: { updatedAt: "desc" },
        take: 150,
      });
      let epHits = 0;
      for (const ep of eps) {
        if (
          q &&
          !includesCI(ep.title, q) &&
          !includesCI(ep.logline, q) &&
          !includesCI(ep.mainConflict, q) &&
          !includesCI(ep.storyArc, q)
        ) {
          continue;
        }
        results.push({
          id: ep.id,
          entityType: "episode",
          title: `Ep ${ep.episodeNumber}: ${ep.title}`,
          snippet: ep.logline || ep.mainConflict || ep.storyArc,
          projectId: ep.project.id,
          projectTitle: ep.project.title,
          updatedAt: ep.updatedAt.toISOString(),
          href: `/projects/${ep.project.id}/series/episodes/${ep.id}`,
        });
        epHits += 1;
        if (epHits >= 15) break;
      }
    }

    // 10. Timeline Events
    if (wantsType("timeline") && !tag) {
      const events = await prisma.timelineEvent.findMany({
        where: {
          project: { workspaceId: workspace.id, deletedAt: null, ...projScope },
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
        include: { project: { select: { id: true, title: true } } },
        orderBy: { updatedAt: "desc" },
        take: 150,
      });
      let evHits = 0;
      for (const ev of events) {
        if (location && !includesCI(ev.location, location)) continue;
        if (
          q &&
          !includesCI(ev.title, q) &&
          !includesCI(ev.description, q) &&
          !includesCI(ev.location, q) &&
          !includesCI(ev.storyDateLabel, q)
        ) {
          continue;
        }
        results.push({
          id: ev.id,
          entityType: "timeline",
          title: ev.title,
          snippet: [ev.storyDateLabel, ev.location, ev.description]
            .filter(Boolean)
            .join(" · "),
          projectId: ev.project.id,
          projectTitle: ev.project.title,
          updatedAt: ev.updatedAt.toISOString(),
          href: `/projects/${ev.project.id}/story?tab=timeline`,
        });
        evHits += 1;
        if (evHits >= 15) break;
      }
    }

    results.sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    return apiOk({ results });
  } catch (err) {
    return handleApiError(err);
  }
}
