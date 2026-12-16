import crypto from "node:crypto";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";

const BackupPayloadSchema = z.object({
  projects: z.array(z.record(z.unknown())).optional().default([]),
  documents: z.array(z.record(z.unknown())).optional().default([]),
  ideas: z.array(z.record(z.unknown())).optional().default([]),
  characters: z.array(z.record(z.unknown())).optional().default([]),
  notes: z.array(z.record(z.unknown())).optional().default([]),
});

function remapIdListJson(rawJson: unknown, idMap: Map<string, string>): string {
  const arr =
    typeof rawJson === "string"
      ? safeJsonParse<string[]>(rawJson, [])
      : Array.isArray(rawJson)
        ? (rawJson as string[])
        : [];
  if (!Array.isArray(arr)) return "[]";
  return JSON.stringify(arr.map((id) => idMap.get(String(id)) ?? String(id)));
}

export async function POST(request: Request) {
  try {
    const { user, workspace } = await requireAuth();
    const raw = await request.json();
    const parsed = BackupPayloadSchema.safeParse(raw?.backupJson ?? raw);

    if (!parsed.success) {
      return apiError("Invalid backup JSON format", 400);
    }

    const data = parsed.data;
    const suffix = user.uiLanguage === "en" ? " (Restored)" : " (Khôi phục)";

    let restoredProjectsCount = 0;
    let restoredDocumentsCount = 0;
    let restoredIdeasCount = 0;
    let restoredCharactersCount = 0;
    let restoredNotesCount = 0;

    await prisma.$transaction(async (tx) => {
      const projectIdMap = new Map<string, string>();
      const episodeIdMap = new Map<string, string>();
      const sceneIdMap = new Map<string, string>();
      const charIdMap = new Map<string, string>();
      const storyElementIdMap = new Map<string, string>();
      const structureIdMap = new Map<string, string>();

      // Pass 1: Projects, Settings, StoryBible (+ StoryElements), Seasons & Episodes, Screenplays
      for (const rawProj of data.projects) {
        if (rawProj.deletedAt) continue;
        const oldProjId = String(rawProj.id || "");
        const newProjId = crypto.randomUUID();
        if (oldProjId) projectIdMap.set(oldProjId, newProjId);

        await tx.project.create({
          data: {
            id: newProjId,
            workspaceId: workspace.id,
            title: `${String(rawProj.title || "Untitled")}${suffix}`,
            projectType: String(rawProj.projectType || "feature_film"),
            genre: String(rawProj.genre || ""),
            writingLanguage: String(rawProj.writingLanguage || "vi"),
            targetMarket: String(rawProj.targetMarket || ""),
            scriptFormat: String(rawProj.scriptFormat || "international"),
            shortDescription: String(rawProj.shortDescription || ""),
            logline: String(rawProj.logline || ""),
            status: String(rawProj.status || "in_development"),
            structureType: String(rawProj.structureType || "three_act"),
            customStructureJson: String(rawProj.customStructureJson || "{}"),
          },
        });
        restoredProjectsCount += 1;

        const settings = rawProj.settings as Record<string, unknown> | undefined;
        if (settings) {
          await tx.projectSettings.create({
            data: {
              projectId: newProjId,
              paperSize: String(settings.paperSize || "us_letter"),
              fontFamily: String(settings.fontFamily || "courier_prime"),
              fontSizePt: Number(settings.fontSizePt || 12),
              lineHeight: Number(settings.lineHeight || 1.0),
              marginsJson: String(settings.marginsJson || "{}"),
              sceneNumberingRule: String(
                settings.sceneNumberingRule || "auto_numeric"
              ),
              headingStyleRule: String(
                settings.headingStyleRule || "uppercase"
              ),
              vietnameseFormatConfigJson: String(
                settings.vietnameseFormatConfigJson || "{}"
              ),
              minutesPerPageEstimate: Number(
                settings.minutesPerPageEstimate || 1.0
              ),
              customElementsJson: String(settings.customElementsJson || "[]"),
            },
          });
        }

        const sb = rawProj.storyBible as Record<string, unknown> | undefined;
        let newSbId: string | null = null;
        if (sb) {
          const createdSb = await tx.storyBible.create({
            data: {
              projectId: newProjId,
              worldOverview: String(sb.worldOverview || ""),
              spatialSetting: String(sb.spatialSetting || ""),
              temporalSetting: String(sb.temporalSetting || ""),
              history: String(sb.history || ""),
              worldRules: String(sb.worldRules || ""),
              culture: String(sb.culture || ""),
              society: String(sb.society || ""),
              politics: String(sb.politics || ""),
              scienceTech: String(sb.scienceTech || ""),
              specialLaws: String(sb.specialLaws || ""),
              mainTheme: String(sb.mainTheme || ""),
              subThemes: String(sb.subThemes || ""),
              message: String(sb.message || ""),
              ideologicalConflict: String(sb.ideologicalConflict || ""),
              storyRules: String(sb.storyRules || ""),
              powerLimits: String(sb.powerLimits || ""),
              supernaturalLaws: String(sb.supernaturalLaws || ""),
              specialConditions: String(sb.specialConditions || ""),
              nonNegotiableCanon: String(sb.nonNegotiableCanon || ""),
              customSectionsJson: String(sb.customSectionsJson || "[]"),
            },
          });
          newSbId = createdSb.id;
        }

        const rawStoryEls = Array.isArray(rawProj.storyElements)
          ? (rawProj.storyElements as Array<Record<string, unknown>>)
          : [];
        if (rawStoryEls.length > 0 && !newSbId) {
          const createdSb = await tx.storyBible.create({
            data: { projectId: newProjId },
          });
          newSbId = createdSb.id;
        }
        if (newSbId) {
          for (const rawSe of rawStoryEls) {
            if (rawSe.deletedAt) continue;
            const newSeId = crypto.randomUUID();
            if (rawSe.id) storyElementIdMap.set(String(rawSe.id), newSeId);
            await tx.storyElement.create({
              data: {
                id: newSeId,
                storyBibleId: newSbId,
                projectId: newProjId,
                category: String(rawSe.category || "worldbuilding"),
                title: String(rawSe.title || "Element"),
                summary: String(rawSe.summary || ""),
                content: String(rawSe.content || ""),
                metadataJson: String(rawSe.metadataJson || "{}"),
                sortOrder: Number(rawSe.sortOrder || 0),
              },
            });
          }
        }

        // Restore Seasons & Episodes
        const rawSeasons = Array.isArray(rawProj.seasons)
          ? (rawProj.seasons as Array<Record<string, unknown>>)
          : [];
        for (const rawSeason of rawSeasons) {
          if (rawSeason.deletedAt) continue;
          const newSeasonId = crypto.randomUUID();
          await tx.season.create({
            data: {
              id: newSeasonId,
              projectId: newProjId,
              seasonNumber: Number(rawSeason.seasonNumber || 1),
              title: String(rawSeason.title || "Season 1"),
              logline: String(rawSeason.logline || ""),
              synopsis: String(rawSeason.synopsis || ""),
              seasonArc: String(rawSeason.seasonArc || ""),
              notes: String(rawSeason.notes || ""),
              sortOrder: Number(rawSeason.sortOrder || 0),
            },
          });

          const rawEps = Array.isArray(rawSeason.episodes)
            ? (rawSeason.episodes as Array<Record<string, unknown>>)
            : [];
          for (const rawEp of rawEps) {
            if (rawEp.deletedAt) continue;
            const newEpId = crypto.randomUUID();
            if (rawEp.id) episodeIdMap.set(String(rawEp.id), newEpId);
            await tx.episode.create({
              data: {
                id: newEpId,
                projectId: newProjId,
                seasonId: newSeasonId,
                episodeNumber: Number(rawEp.episodeNumber || 1),
                title: String(rawEp.title || "Episode"),
                logline: String(rawEp.logline || ""),
                synopsis: String(rawEp.synopsis || ""),
                mainConflict: String(rawEp.mainConflict || ""),
                characterFocusJson: String(rawEp.characterFocusJson || "[]"),
                storyArc: String(rawEp.storyArc || ""),
                status: String(rawEp.status || "idea"),
                notes: String(rawEp.notes || ""),
                sortOrder: Number(rawEp.sortOrder || 0),
              },
            });
          }
        }

        // Restore Screenplays, Scenes, ScriptElements & Versions
        const screenplays = Array.isArray(rawProj.screenplays)
          ? (rawProj.screenplays as Array<Record<string, unknown>>)
          : [];
        for (const rawSp of screenplays) {
          if (rawSp.deletedAt) continue;
          const newSpId = crypto.randomUUID();
          const mappedEpId = rawSp.episodeId
            ? episodeIdMap.get(String(rawSp.episodeId)) ?? null
            : null;
          await tx.screenplay.create({
            data: {
              id: newSpId,
              projectId: newProjId,
              episodeId: mappedEpId,
              title: String(rawSp.title || "Screenplay"),
              formatStandard: String(rawSp.formatStandard || "international"),
              pageCount: Number(rawSp.pageCount || 0),
              wordCount: Number(rawSp.wordCount || 0),
              sceneCount: Number(rawSp.sceneCount || 0),
              estimatedRuntimeMin: Number(rawSp.estimatedRuntimeMin || 0),
            },
          });

          const rawScenes = Array.isArray(rawSp.scenes)
            ? (rawSp.scenes as Array<Record<string, unknown>>)
            : [];
          for (const rawSc of rawScenes) {
            if (rawSc.deletedAt) continue;
            const newScId = crypto.randomUUID();
            if (rawSc.id) sceneIdMap.set(String(rawSc.id), newScId);
            await tx.scene.create({
              data: {
                id: newScId,
                screenplayId: newSpId,
                sceneNumber: String(rawSc.sceneNumber || "1"),
                heading: String(rawSc.heading || ""),
                intExt: String(rawSc.intExt || ""),
                location: String(rawSc.location || ""),
                timeOfDay: String(rawSc.timeOfDay || ""),
                synopsis: String(rawSc.synopsis || ""),
                notes: String(rawSc.notes || ""),
                actLabel: String(rawSc.actLabel || ""),
                sortOrder: Number(rawSc.sortOrder || 0),
              },
            });
          }

          const rawEls = Array.isArray(rawSp.elements)
            ? (rawSp.elements as Array<Record<string, unknown>>)
            : [];
          const restoredElements: Array<{
            id: string;
            type: string;
            content: string;
            sceneId: string | null;
          }> = [];
          if (rawEls.length > 0) {
            await tx.scriptElement.createMany({
              data: rawEls.map((el, idx) => {
                const newElId = crypto.randomUUID();
                const mappedScId = el.sceneId
                  ? sceneIdMap.get(String(el.sceneId)) ?? null
                  : null;
                restoredElements.push({
                  id: newElId,
                  type: String(el.type || "action"),
                  content: String(el.content || ""),
                  sceneId: mappedScId,
                });
                return {
                  id: newElId,
                  screenplayId: newSpId,
                  sceneId: mappedScId,
                  type: String(el.type || "action"),
                  content: String(el.content || ""),
                  sortOrder: Number(el.sortOrder ?? idx),
                  formattingAttrsJson: String(el.formattingAttrsJson || "{}"),
                };
              }),
            });
          }

          const rawVersions = Array.isArray(rawSp.versions)
            ? (rawSp.versions as Array<Record<string, unknown>>)
            : [];
          let currentVersionId: string | null = null;
          if (rawVersions.length > 0) {
            for (const rv of rawVersions) {
              const newVerId = crypto.randomUUID();
              const snapEls = safeJsonParse<
                Array<{
                  id?: string;
                  type?: string;
                  content?: string;
                  sceneId?: string | null;
                }>
              >(String(rv.snapshotJson || "[]"), []);
              const remappedSnap = snapEls.map((se) => ({
                id: se.id ? String(se.id) : crypto.randomUUID(),
                type: String(se.type || "action"),
                content: String(se.content || ""),
                sceneId: se.sceneId
                  ? sceneIdMap.get(String(se.sceneId)) ?? null
                  : null,
              }));
              await tx.screenplayVersion.create({
                data: {
                  id: newVerId,
                  screenplayId: newSpId,
                  versionNumber: Number(rv.versionNumber || 1),
                  label: String(rv.label || "Draft 1"),
                  notes: String(rv.notes || ""),
                  isCurrent: Boolean(rv.isCurrent),
                  snapshotJson: JSON.stringify(remappedSnap),
                },
              });
              if (rv.isCurrent) currentVersionId = newVerId;
            }
          } else {
            const v1 = await tx.screenplayVersion.create({
              data: {
                screenplayId: newSpId,
                versionNumber: 1,
                label: "Draft 1",
                isCurrent: true,
                snapshotJson: JSON.stringify(restoredElements),
              },
            });
            currentVersionId = v1.id;
          }

          if (currentVersionId) {
            await tx.screenplay.update({
              where: { id: newSpId },
              data: { currentVersionId },
            });
          }
        }
      }

      // Pass 2: Restore Workspace Characters so charIdMap is populated for Relationships, Beats, Timeline & Notes
      for (const rawChar of data.characters) {
        if (rawChar.deletedAt) continue;
        const newCharId = crypto.randomUUID();
        if (rawChar.id) charIdMap.set(String(rawChar.id), newCharId);
        const mappedProjId = rawChar.projectId
          ? projectIdMap.get(String(rawChar.projectId)) ?? null
          : null;

        await tx.character.create({
          data: {
            id: newCharId,
            workspaceId: workspace.id,
            projectId: mappedProjId,
            name: String(rawChar.name || "Character"),
            nickname: String(rawChar.nickname || ""),
            age: String(rawChar.age || ""),
            gender: String(rawChar.gender || ""),
            occupation: String(rawChar.occupation || ""),
            role: String(rawChar.role || "supporting"),
            species: String(rawChar.species || ""),
            firstAppearance: String(rawChar.firstAppearance || ""),
            physicalProfileJson: String(rawChar.physicalProfileJson || "{}"),
            psychologicalProfileJson: String(
              rawChar.psychologicalProfileJson || "{}"
            ),
            developmentProfileJson: String(
              rawChar.developmentProfileJson || "{}"
            ),
            isUniverseShared: Boolean(rawChar.isUniverseShared),
            universeTag: String(rawChar.universeTag || ""),
          },
        });
        restoredCharactersCount += 1;
      }

      // Pass 3: Project-scoped StoryStructures, Beats, TimelineEvents & Relationships
      for (const rawProj of data.projects) {
        if (rawProj.deletedAt) continue;
        const oldProjId = String(rawProj.id || "");
        const newProjId = projectIdMap.get(oldProjId);
        if (!newProjId) continue;

        const rawRels = Array.isArray(rawProj.relationships)
          ? (rawProj.relationships as Array<Record<string, unknown>>)
          : [];
        for (const rel of rawRels) {
          const src = charIdMap.get(String(rel.sourceCharacterId || ""));
          const tgt = charIdMap.get(String(rel.targetCharacterId || ""));
          if (!src || !tgt || src === tgt) continue;
          await tx.characterRelationship.create({
            data: {
              projectId: newProjId,
              sourceCharacterId: src,
              targetCharacterId: tgt,
              relationshipType: String(rel.relationshipType || "custom"),
              customLabel: String(rel.customLabel || ""),
              description: String(rel.description || ""),
              isBidirectional: rel.isBidirectional !== false,
            },
          });
        }

        const rawStructures = Array.isArray(rawProj.structures)
          ? (rawProj.structures as Array<Record<string, unknown>>)
          : [];
        for (const st of rawStructures) {
          const newStId = crypto.randomUUID();
          if (st.id) structureIdMap.set(String(st.id), newStId);
          await tx.storyStructure.create({
            data: {
              id: newStId,
              projectId: newProjId,
              episodeId: st.episodeId
                ? episodeIdMap.get(String(st.episodeId)) ?? null
                : null,
              templateType: String(st.templateType || "three_act"),
              name: String(st.name || "Structure"),
              description: String(st.description || ""),
              sectionsJson: String(st.sectionsJson || "[]"),
            },
          });
        }

        const rawBeats = Array.isArray(rawProj.beats)
          ? (rawProj.beats as Array<Record<string, unknown>>)
          : [];
        for (const b of rawBeats) {
          await tx.storyBeat.create({
            data: {
              projectId: newProjId,
              storyStructureId: b.storyStructureId
                ? structureIdMap.get(String(b.storyStructureId)) ?? null
                : null,
              episodeId: b.episodeId
                ? episodeIdMap.get(String(b.episodeId)) ?? null
                : null,
              sceneId: b.sceneId
                ? sceneIdMap.get(String(b.sceneId)) ?? null
                : null,
              sectionKey: String(b.sectionKey || ""),
              title: String(b.title || "Beat"),
              description: String(b.description || ""),
              storyFunction: String(b.storyFunction || ""),
              conflict: String(b.conflict || ""),
              emotionalChange: String(b.emotionalChange || ""),
              characterIdsJson: remapIdListJson(b.characterIdsJson, charIdMap),
              sortOrder: Number(b.sortOrder || 0),
            },
          });
        }

        const rawEvents = Array.isArray(rawProj.timelineEvents)
          ? (rawProj.timelineEvents as Array<Record<string, unknown>>)
          : [];
        for (const ev of rawEvents) {
          await tx.timelineEvent.create({
            data: {
              projectId: newProjId,
              episodeId: ev.episodeId
                ? episodeIdMap.get(String(ev.episodeId)) ?? null
                : null,
              sceneId: ev.sceneId
                ? sceneIdMap.get(String(ev.sceneId)) ?? null
                : null,
              title: String(ev.title || "Event"),
              description: String(ev.description || ""),
              storyDateLabel: String(ev.storyDateLabel || ""),
              chronologyOrder: Number(ev.chronologyOrder || 0),
              narrativeOrder: Number(ev.narrativeOrder || 0),
              location: String(ev.location || ""),
              characterIdsJson: remapIdListJson(ev.characterIdsJson, charIdMap),
              storylineTrack: String(ev.storylineTrack || "main"),
              notes: String(ev.notes || ""),
            },
          });
        }
      }

      // Pass 4: Standalone or project-linked Documents
      for (const rawDoc of data.documents) {
        if (rawDoc.deletedAt) continue;
        const newDocId = crypto.randomUUID();
        const mappedProjId = rawDoc.projectId
          ? projectIdMap.get(String(rawDoc.projectId)) ?? null
          : null;
        await tx.document.create({
          data: {
            id: newDocId,
            workspaceId: workspace.id,
            projectId: mappedProjId,
            episodeId: rawDoc.episodeId
              ? episodeIdMap.get(String(rawDoc.episodeId)) ?? null
              : null,
            characterId: rawDoc.characterId
              ? charIdMap.get(String(rawDoc.characterId)) ?? null
              : null,
            sceneId: rawDoc.sceneId
              ? sceneIdMap.get(String(rawDoc.sceneId)) ?? null
              : null,
            docType: String(rawDoc.docType || "custom"),
            title: `${String(rawDoc.title || "Document")}${mappedProjId ? "" : suffix}`,
            content: String(rawDoc.content || ""),
            formatMetaJson: String(rawDoc.formatMetaJson || "{}"),
            currentRevision: 1,
          },
        });
        await tx.documentVersion.create({
          data: {
            documentId: newDocId,
            versionNumber: 1,
            label: "Restored",
            content: String(rawDoc.content || ""),
          },
        });
        restoredDocumentsCount += 1;
      }

      // Pass 5: Notes & Ideas
      for (const rawNote of data.notes) {
        if (rawNote.deletedAt) continue;
        const mappedProjId = rawNote.projectId
          ? projectIdMap.get(String(rawNote.projectId)) ?? null
          : null;
        await tx.note.create({
          data: {
            workspaceId: workspace.id,
            projectId: mappedProjId,
            episodeId: rawNote.episodeId
              ? episodeIdMap.get(String(rawNote.episodeId)) ?? null
              : null,
            characterId: rawNote.characterId
              ? charIdMap.get(String(rawNote.characterId)) ?? null
              : null,
            sceneId: rawNote.sceneId
              ? sceneIdMap.get(String(rawNote.sceneId)) ?? null
              : null,
            storyElementId: rawNote.storyElementId
              ? storyElementIdMap.get(String(rawNote.storyElementId)) ?? null
              : null,
            title: `${String(rawNote.title || "Note")}${mappedProjId ? "" : suffix}`,
            content: String(rawNote.content || ""),
            chapterOrAct: String(rawNote.chapterOrAct || ""),
            sourceUrl: String(rawNote.sourceUrl || ""),
            sourceCitation: String(rawNote.sourceCitation || ""),
            category: String(rawNote.category || "general"),
          },
        });
        restoredNotesCount += 1;
      }

      for (const rawIdea of data.ideas) {
        if (rawIdea.deletedAt) continue;
        await tx.idea.create({
          data: {
            workspaceId: workspace.id,
            title: `${String(rawIdea.title || "Idea")}${suffix}`,
            coreConcept: String(rawIdea.coreConcept || ""),
            inspiration: String(rawIdea.inspiration || ""),
            genre: String(rawIdea.genre || ""),
            theme: String(rawIdea.theme || ""),
            notes: String(rawIdea.notes || ""),
            category: String(rawIdea.category || "general"),
          },
        });
        restoredIdeasCount += 1;
      }
    });

    return apiOk({
      restoredProjectsCount,
      restoredDocumentsCount,
      restoredIdeasCount,
      restoredCharactersCount,
      restoredNotesCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
