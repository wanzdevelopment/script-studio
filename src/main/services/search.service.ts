import { eq } from "drizzle-orm";
import type {
  GlobalSearchEntityType,
  GlobalSearchInput,
  GlobalSearchResponseDto,
  GlobalSearchResultDto,
} from "@shared/contracts/search.contract";
import {
  characters,
  documents,
  episodes,
  notes,
  projects,
  scenes,
  screenplays,
  scriptElements,
  storyBibles,
  storyElements,
  tagRelations,
  tags,
  timelineEvents,
} from "@main/database/schema";
import { includesViCI, matchesDateRange } from "@main/services/text-search";
import type { ActiveVaultContext } from "@main/services/vault.service";

export function globalSearch(
  ctx: ActiveVaultContext,
  input: GlobalSearchInput
): GlobalSearchResponseDto {
  const q = (input.q ?? "").trim();
  const activeTypes = new Set<GlobalSearchEntityType>(input.types ?? []);
  const wantsType = (t: GlobalSearchEntityType) =>
    activeTypes.size === 0 || activeTypes.has(t);
  const projectFilterId =
    input.projectId && input.projectId !== "all" ? input.projectId : null;
  const tagFilter = (input.tag ?? "").trim();
  const characterFilter = (input.character ?? "").trim();
  const locationFilter = (input.location ?? "").trim();

  const results: GlobalSearchResultDto[] = [];

  const allProjects = ctx.db
    .select()
    .from(projects)
    .where(eq(projects.workspaceId, ctx.workspaceId))
    .all()
    .filter((p) => !p.deletedAt);

  const projectMap = new Map(allProjects.map((p) => [p.id, p]));

  let taggedNoteIds: Set<string> | null = null;
  if (tagFilter) {
    const wsTags = ctx.db
      .select()
      .from(tags)
      .where(eq(tags.workspaceId, ctx.workspaceId))
      .all()
      .filter((t) => includesViCI(t.name, tagFilter));
    const matchingTagIds = new Set(wsTags.map((t) => t.id));
    const rels = ctx.db.select().from(tagRelations).all();
    taggedNoteIds = new Set(
      rels
        .filter((r) => matchingTagIds.has(r.tagId) && r.entityType === "note")
        .map((r) => r.entityId)
    );
  }

  // 1. Projects
  if (wantsType("project") && !characterFilter && !locationFilter && !tagFilter) {
    let hits = 0;
    for (const p of allProjects) {
      if (projectFilterId && p.id !== projectFilterId) continue;
      if (!matchesDateRange(p.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (
        q &&
        !includesViCI(p.title, q) &&
        !includesViCI(p.genre, q) &&
        !includesViCI(p.logline, q) &&
        !includesViCI(p.shortDescription, q)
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
        updatedAt: p.updatedAt,
        href: `/projects/${p.id}`,
      });
      hits += 1;
      if (hits >= 15) break;
    }
  }

  // 2. Screenplays
  const allScreenplays = ctx.db
    .select()
    .from(screenplays)
    .all()
    .filter((sp) => !sp.deletedAt && projectMap.has(sp.projectId));
  const screenplayMap = new Map(allScreenplays.map((s) => [s.id, s]));

  if (wantsType("screenplay") && !characterFilter && !locationFilter && !tagFilter) {
    let hits = 0;
    for (const sp of allScreenplays) {
      if (projectFilterId && sp.projectId !== projectFilterId) continue;
      if (!matchesDateRange(sp.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (q && !includesViCI(sp.title, q)) continue;
      const proj = projectMap.get(sp.projectId);
      results.push({
        id: sp.id,
        entityType: "screenplay",
        title: sp.title,
        snippet: `${sp.pageCount} pages · ${sp.sceneCount} scenes · ${sp.wordCount} words`,
        projectId: sp.projectId,
        projectTitle: proj?.title ?? null,
        updatedAt: sp.updatedAt,
        href: `/projects/${sp.projectId}/screenplay/${sp.id}`,
      });
      hits += 1;
      if (hits >= 15) break;
    }
  }

  // 3. Scenes & 4. Dialogue
  const allScenes = ctx.db
    .select()
    .from(scenes)
    .all()
    .filter((sc) => !sc.deletedAt && screenplayMap.has(sc.screenplayId));
  const sceneMap = new Map(allScenes.map((s) => [s.id, s]));

  if (wantsType("scene") && !tagFilter) {
    let hits = 0;
    for (const sc of allScenes) {
      const sp = screenplayMap.get(sc.screenplayId)!;
      if (projectFilterId && sp.projectId !== projectFilterId) continue;
      if (!matchesDateRange(sc.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (locationFilter && !includesViCI(sc.location, locationFilter)) continue;

      if (characterFilter) {
        const els = ctx.db
          .select()
          .from(scriptElements)
          .where(eq(scriptElements.sceneId, sc.id))
          .all();
        const hasCue = els.some(
          (el) =>
            el.type === "character" && includesViCI(el.content, characterFilter)
        );
        if (!hasCue) continue;
      }

      if (
        q &&
        !includesViCI(sc.heading, q) &&
        !includesViCI(sc.location, q) &&
        !includesViCI(sc.synopsis, q) &&
        !includesViCI(sc.notes, q)
      ) {
        continue;
      }
      const proj = projectMap.get(sp.projectId);
      results.push({
        id: sc.id,
        entityType: "scene",
        title: `#${sc.sceneNumber} ${sc.heading || sc.location}`,
        snippet: sc.synopsis || sc.notes || sc.location,
        projectId: sp.projectId,
        projectTitle: proj?.title ?? null,
        updatedAt: sc.updatedAt,
        href: `/projects/${sp.projectId}/screenplay/${sp.id}`,
      });
      hits += 1;
      if (hits >= 20) break;
    }
  }

  if (wantsType("dialogue") && !tagFilter && (q || characterFilter || locationFilter)) {
    const dialogues = ctx.db
      .select()
      .from(scriptElements)
      .where(eq(scriptElements.type, "dialogue"))
      .all();
    let hits = 0;
    for (const d of dialogues) {
      const sp = screenplayMap.get(d.screenplayId);
      if (!sp) continue;
      if (projectFilterId && sp.projectId !== projectFilterId) continue;
      if (!matchesDateRange(d.updatedAt, input.dateFrom, input.dateTo)) continue;
      const sc = d.sceneId ? sceneMap.get(d.sceneId) : undefined;
      if (d.sceneId && !sc) continue;
      if (locationFilter && (!sc || !includesViCI(sc.location, locationFilter))) {
        continue;
      }
      if (q && !includesViCI(d.content, q)) continue;
      const proj = projectMap.get(sp.projectId);
      results.push({
        id: d.id,
        entityType: "dialogue",
        title: sc
          ? `${sp.title} · #${sc.sceneNumber} ${sc.heading}`
          : sp.title,
        snippet: d.content,
        projectId: sp.projectId,
        projectTitle: proj?.title ?? null,
        updatedAt: d.updatedAt,
        href: `/projects/${sp.projectId}/screenplay/${sp.id}`,
      });
      hits += 1;
      if (hits >= 25) break;
    }
  }

  // 5. Characters
  if (wantsType("character") && !locationFilter && !tagFilter) {
    const chars = ctx.db
      .select()
      .from(characters)
      .where(eq(characters.workspaceId, ctx.workspaceId))
      .all()
      .filter((c) => !c.deletedAt);
    let hits = 0;
    for (const ch of chars) {
      if (projectFilterId && ch.projectId !== projectFilterId) continue;
      if (!matchesDateRange(ch.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (characterFilter && !includesViCI(ch.name, characterFilter)) continue;
      if (
        q &&
        !includesViCI(ch.name, q) &&
        !includesViCI(ch.nickname, q) &&
        !includesViCI(ch.occupation, q) &&
        !includesViCI(ch.role, q)
      ) {
        continue;
      }
      const proj = ch.projectId ? projectMap.get(ch.projectId) : undefined;
      results.push({
        id: ch.id,
        entityType: "character",
        title: ch.name,
        snippet: [ch.role, ch.occupation].filter(Boolean).join(" · "),
        projectId: ch.projectId,
        projectTitle: proj?.title ?? null,
        updatedAt: ch.updatedAt,
        href: ch.projectId ? `/projects/${ch.projectId}/story` : "/projects",
      });
      hits += 1;
      if (hits >= 20) break;
    }
  }

  // 6. Story Bible & Story Elements
  if (wantsType("story_bible") && !characterFilter && !tagFilter) {
    const bibles = ctx.db
      .select()
      .from(storyBibles)
      .all()
      .filter((sb) => projectMap.has(sb.projectId));

    for (const sb of bibles) {
      if (projectFilterId && sb.projectId !== projectFilterId) continue;
      if (!matchesDateRange(sb.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (locationFilter && !includesViCI(sb.spatialSetting, locationFilter)) {
        continue;
      }
      const fields = [
        sb.worldOverview,
        sb.spatialSetting,
        sb.temporalSetting,
        sb.history,
        sb.worldRules,
        sb.mainTheme,
        sb.storyRules,
        sb.nonNegotiableCanon,
      ];
      const matched = q
        ? fields.find((f) => includesViCI(f, q))
        : fields.find((f) => f.trim());
      if (!matched) continue;
      const proj = projectMap.get(sb.projectId)!;
      results.push({
        id: sb.id,
        entityType: "story_bible",
        title: `${proj.title} — Story Bible`,
        snippet: matched.slice(0, 160),
        projectId: proj.id,
        projectTitle: proj.title,
        updatedAt: sb.updatedAt,
        href: `/projects/${proj.id}/story`,
      });
    }

    const els = ctx.db
      .select()
      .from(storyElements)
      .all()
      .filter((e) => !e.deletedAt && projectMap.has(e.projectId));
    let sbHits = 0;
    for (const el of els) {
      if (projectFilterId && el.projectId !== projectFilterId) continue;
      if (!matchesDateRange(el.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (locationFilter && !includesViCI(el.title, locationFilter)) continue;
      if (
        q &&
        !includesViCI(el.title, q) &&
        !includesViCI(el.summary, q) &&
        !includesViCI(el.content, q)
      ) {
        continue;
      }
      const proj = projectMap.get(el.projectId)!;
      results.push({
        id: el.id,
        entityType: "story_bible",
        title: el.title,
        snippet: el.summary || el.content.slice(0, 140),
        projectId: proj.id,
        projectTitle: proj.title,
        updatedAt: el.updatedAt,
        href: `/projects/${proj.id}/story`,
      });
      sbHits += 1;
      if (sbHits >= 15) break;
    }
  }

  // 7. Documents
  if (wantsType("document") && !characterFilter && !locationFilter && !tagFilter) {
    const docs = ctx.db
      .select()
      .from(documents)
      .where(eq(documents.workspaceId, ctx.workspaceId))
      .all()
      .filter((d) => !d.deletedAt);
    let hits = 0;
    for (const d of docs) {
      if (projectFilterId && d.projectId !== projectFilterId) continue;
      if (!matchesDateRange(d.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (q && !includesViCI(d.title, q) && !includesViCI(d.content, q)) continue;
      const proj = d.projectId ? projectMap.get(d.projectId) : undefined;
      results.push({
        id: d.id,
        entityType: "document",
        title: d.title,
        snippet: d.content.slice(0, 160),
        projectId: d.projectId,
        projectTitle: proj?.title ?? null,
        updatedAt: d.updatedAt,
        href: `/documents/${d.id}`,
      });
      hits += 1;
      if (hits >= 20) break;
    }
  }

  // 8. Notes
  if (wantsType("note") && !characterFilter && !locationFilter) {
    const wsNotes = ctx.db
      .select()
      .from(notes)
      .where(eq(notes.workspaceId, ctx.workspaceId))
      .all()
      .filter((n) => !n.deletedAt);
    let hits = 0;
    for (const n of wsNotes) {
      if (projectFilterId && n.projectId !== projectFilterId) continue;
      if (!matchesDateRange(n.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (taggedNoteIds && !taggedNoteIds.has(n.id)) continue;
      if (q && !includesViCI(n.title, q) && !includesViCI(n.content, q)) continue;
      const proj = n.projectId ? projectMap.get(n.projectId) : undefined;
      results.push({
        id: n.id,
        entityType: "note",
        title: n.title,
        snippet: n.content.slice(0, 160),
        projectId: n.projectId,
        projectTitle: proj?.title ?? null,
        updatedAt: n.updatedAt,
        href: n.projectId ? `/projects/${n.projectId}/story` : "/dashboard",
      });
      hits += 1;
      if (hits >= 15) break;
    }
  }

  // 9. Episodes
  if (wantsType("episode") && !characterFilter && !locationFilter && !tagFilter) {
    const eps = ctx.db
      .select()
      .from(episodes)
      .all()
      .filter((e) => !e.deletedAt && projectMap.has(e.projectId));
    let hits = 0;
    for (const ep of eps) {
      if (projectFilterId && ep.projectId !== projectFilterId) continue;
      if (!matchesDateRange(ep.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (
        q &&
        !includesViCI(ep.title, q) &&
        !includesViCI(ep.logline, q) &&
        !includesViCI(ep.synopsis, q)
      ) {
        continue;
      }
      const proj = projectMap.get(ep.projectId)!;
      results.push({
        id: ep.id,
        entityType: "episode",
        title: `Ep ${ep.episodeNumber}: ${ep.title}`,
        snippet: ep.logline || ep.synopsis.slice(0, 140),
        projectId: proj.id,
        projectTitle: proj.title,
        updatedAt: ep.updatedAt,
        href: `/projects/${proj.id}/series`,
      });
      hits += 1;
      if (hits >= 15) break;
    }
  }

  // 10. Timeline
  if (wantsType("timeline") && !characterFilter && !tagFilter) {
    const events = ctx.db
      .select()
      .from(timelineEvents)
      .all()
      .filter((t) => projectMap.has(t.projectId));
    let hits = 0;
    for (const ev of events) {
      if (projectFilterId && ev.projectId !== projectFilterId) continue;
      if (!matchesDateRange(ev.updatedAt, input.dateFrom, input.dateTo)) continue;
      if (locationFilter && !includesViCI(ev.location, locationFilter)) continue;
      if (
        q &&
        !includesViCI(ev.title, q) &&
        !includesViCI(ev.description, q) &&
        !includesViCI(ev.storyDateLabel, q)
      ) {
        continue;
      }
      const proj = projectMap.get(ev.projectId)!;
      results.push({
        id: ev.id,
        entityType: "timeline",
        title: ev.storyDateLabel ? `${ev.storyDateLabel} · ${ev.title}` : ev.title,
        snippet: ev.description || ev.location,
        projectId: proj.id,
        projectTitle: proj.title,
        updatedAt: ev.updatedAt,
        href: `/projects/${proj.id}/story`,
      });
      hits += 1;
      if (hits >= 15) break;
    }
  }

  results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    results,
    total: results.length,
  };
}
