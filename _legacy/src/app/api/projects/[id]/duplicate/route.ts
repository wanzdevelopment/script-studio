import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";

function remapIdArrayJson(
  rawJson: string | null | undefined,
  idMap: Map<string, string>
): string {
  const arr = safeJsonParse<string[]>(rawJson, []);
  if (!Array.isArray(arr)) return "[]";
  return JSON.stringify(arr.map((id) => idMap.get(id) ?? id));
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, workspace } = await requireAuth();
    const { id } = await context.params;

    const source = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      include: {
        settings: true,
        storyBible: true,
        storyElements: { where: { deletedAt: null }, orderBy: { sortOrder: "asc" } },
        characters: { where: { deletedAt: null } },
        projectChars: {
          where: { character: { deletedAt: null } },
          include: { character: true },
        },
        relationships: true,
        structures: true,
        beats: { orderBy: { sortOrder: "asc" } },
        timelineEvents: { orderBy: { chronologyOrder: "asc" } },
        seasons: {
          where: { deletedAt: null },
          orderBy: { sortOrder: "asc" },
          include: {
            episodes: {
              where: { deletedAt: null },
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        screenplays: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
          include: {
            scenes: {
              where: { deletedAt: null },
              orderBy: { sortOrder: "asc" },
              include: { characters: true },
            },
            elements: { orderBy: { sortOrder: "asc" } },
          },
        },
        documents: {
          where: { deletedAt: null },
        },
        notes: {
          where: { deletedAt: null },
        },
      },
    });

    if (!source) {
      return apiError("Project not found", 404);
    }

    const copySuffix = user.uiLanguage === "en" ? " (Copy)" : " (Bản sao)";

    const duplicated = await prisma.$transaction(async (tx) => {
      const seasonIdMap = new Map<string, string>();
      const episodeIdMap = new Map<string, string>();
      const sceneIdMap = new Map<string, string>();
      const storyElementIdMap = new Map<string, string>();
      const charIdMap = new Map<string, string>();
      const structureIdMap = new Map<string, string>();

      const newProject = await tx.project.create({
        data: {
          workspaceId: workspace.id,
          title: `${source.title}${copySuffix}`,
          projectType: source.projectType,
          genre: source.genre,
          writingLanguage: source.writingLanguage,
          targetMarket: source.targetMarket,
          scriptFormat: source.scriptFormat,
          shortDescription: source.shortDescription,
          logline: source.logline,
          status: source.status === "archived" ? "in_development" : source.status,
          structureType: source.structureType,
          customStructureJson: source.customStructureJson,
          lastOpenedAt: new Date(),
        },
      });

      if (source.settings) {
        await tx.projectSettings.create({
          data: {
            projectId: newProject.id,
            paperSize: source.settings.paperSize,
            fontFamily: source.settings.fontFamily,
            fontSizePt: source.settings.fontSizePt,
            lineHeight: source.settings.lineHeight,
            marginsJson: source.settings.marginsJson,
            sceneNumberingRule: source.settings.sceneNumberingRule,
            headingStyleRule: source.settings.headingStyleRule,
            vietnameseFormatConfigJson:
              source.settings.vietnameseFormatConfigJson,
            minutesPerPageEstimate: source.settings.minutesPerPageEstimate,
            customElementsJson: source.settings.customElementsJson,
          },
        });
      }

      if (source.storyBible) {
        const clonedSb = await tx.storyBible.create({
          data: {
            projectId: newProject.id,
            worldOverview: source.storyBible.worldOverview,
            spatialSetting: source.storyBible.spatialSetting,
            temporalSetting: source.storyBible.temporalSetting,
            history: source.storyBible.history,
            worldRules: source.storyBible.worldRules,
            culture: source.storyBible.culture,
            society: source.storyBible.society,
            politics: source.storyBible.politics,
            scienceTech: source.storyBible.scienceTech,
            specialLaws: source.storyBible.specialLaws,
            mainTheme: source.storyBible.mainTheme,
            subThemes: source.storyBible.subThemes,
            message: source.storyBible.message,
            ideologicalConflict: source.storyBible.ideologicalConflict,
            storyRules: source.storyBible.storyRules,
            powerLimits: source.storyBible.powerLimits,
            supernaturalLaws: source.storyBible.supernaturalLaws,
            specialConditions: source.storyBible.specialConditions,
            nonNegotiableCanon: source.storyBible.nonNegotiableCanon,
            customSectionsJson: source.storyBible.customSectionsJson,
          },
        });

        for (const se of source.storyElements) {
          const clonedEl = await tx.storyElement.create({
            data: {
              storyBibleId: clonedSb.id,
              projectId: newProject.id,
              category: se.category,
              title: se.title,
              summary: se.summary,
              content: se.content,
              metadataJson: se.metadataJson,
              sortOrder: se.sortOrder,
            },
          });
          storyElementIdMap.set(se.id, clonedEl.id);
        }
      }

      // Clone Characters owned by source project; preserve universe links for shared external characters
      for (const ch of source.characters) {
        if (ch.isUniverseShared) {
          charIdMap.set(ch.id, ch.id);
          await tx.projectCharacter.upsert({
            where: {
              projectId_characterId: {
                projectId: newProject.id,
                characterId: ch.id,
              },
            },
            update: {},
            create: {
              projectId: newProject.id,
              characterId: ch.id,
            },
          });
        } else {
          const clonedChar = await tx.character.create({
            data: {
              workspaceId: workspace.id,
              projectId: newProject.id,
              name: ch.name,
              nickname: ch.nickname,
              age: ch.age,
              gender: ch.gender,
              occupation: ch.occupation,
              role: ch.role,
              species: ch.species,
              firstAppearance: ch.firstAppearance,
              physicalProfileJson: ch.physicalProfileJson,
              psychologicalProfileJson: ch.psychologicalProfileJson,
              developmentProfileJson: ch.developmentProfileJson,
              isUniverseShared: false,
              universeTag: ch.universeTag,
            },
          });
          charIdMap.set(ch.id, clonedChar.id);
        }
      }

      for (const pc of source.projectChars) {
        if (charIdMap.has(pc.characterId)) continue;
        charIdMap.set(pc.characterId, pc.characterId);
        await tx.projectCharacter.upsert({
          where: {
            projectId_characterId: {
              projectId: newProject.id,
              characterId: pc.characterId,
            },
          },
          update: { roleInProject: pc.roleInProject, notes: pc.notes },
          create: {
            projectId: newProject.id,
            characterId: pc.characterId,
            roleInProject: pc.roleInProject,
            notes: pc.notes,
          },
        });
      }

      for (const rel of source.relationships) {
        const srcId = charIdMap.get(rel.sourceCharacterId);
        const tgtId = charIdMap.get(rel.targetCharacterId);
        if (!srcId || !tgtId || srcId === tgtId) continue;
        await tx.characterRelationship.create({
          data: {
            projectId: newProject.id,
            sourceCharacterId: srcId,
            targetCharacterId: tgtId,
            relationshipType: rel.relationshipType,
            customLabel: rel.customLabel,
            description: rel.description,
            isBidirectional: rel.isBidirectional,
          },
        });
      }

      // Clone Seasons & Episodes
      for (const season of source.seasons) {
        const clonedSeason = await tx.season.create({
          data: {
            projectId: newProject.id,
            seasonNumber: season.seasonNumber,
            title: season.title,
            logline: season.logline,
            synopsis: season.synopsis,
            seasonArc: season.seasonArc,
            notes: season.notes,
            sortOrder: season.sortOrder,
          },
        });
        seasonIdMap.set(season.id, clonedSeason.id);

        for (const ep of season.episodes) {
          const clonedEp = await tx.episode.create({
            data: {
              projectId: newProject.id,
              seasonId: clonedSeason.id,
              episodeNumber: ep.episodeNumber,
              title: ep.title,
              logline: ep.logline,
              synopsis: ep.synopsis,
              mainConflict: ep.mainConflict,
              characterFocusJson: remapIdArrayJson(ep.characterFocusJson, charIdMap),
              storyArc: ep.storyArc,
              status: ep.status,
              notes: ep.notes,
              sortOrder: ep.sortOrder,
            },
          });
          episodeIdMap.set(ep.id, clonedEp.id);
        }
      }

      // Clone Screenplays, Scenes, SceneCharacters, ScriptElements & initial snapshot
      for (const sp of source.screenplays) {
        const clonedSp = await tx.screenplay.create({
          data: {
            projectId: newProject.id,
            episodeId: sp.episodeId ? episodeIdMap.get(sp.episodeId) ?? null : null,
            title: `${sp.title}${copySuffix}`,
            formatStandard: sp.formatStandard,
            pageCount: sp.pageCount,
            wordCount: sp.wordCount,
            sceneCount: sp.sceneCount,
            estimatedRuntimeMin: sp.estimatedRuntimeMin,
          },
        });

        for (const sc of sp.scenes) {
          const clonedScene = await tx.scene.create({
            data: {
              screenplayId: clonedSp.id,
              sceneNumber: sc.sceneNumber,
              heading: sc.heading,
              intExt: sc.intExt,
              location: sc.location,
              timeOfDay: sc.timeOfDay,
              synopsis: sc.synopsis,
              notes: sc.notes,
              actLabel: sc.actLabel,
              sortOrder: sc.sortOrder,
            },
          });
          sceneIdMap.set(sc.id, clonedScene.id);

          for (const scChar of sc.characters) {
            const mappedCharId = charIdMap.get(scChar.characterId);
            if (!mappedCharId) continue;
            await tx.sceneCharacter.create({
              data: {
                sceneId: clonedScene.id,
                characterId: mappedCharId,
              },
            });
          }
        }

        const clonedElementsSnapshot: Array<{
          id: string;
          type: string;
          content: string;
          sceneId: string | null;
        }> = [];

        for (const el of sp.elements) {
          const mappedSceneId = el.sceneId ? sceneIdMap.get(el.sceneId) ?? null : null;
          const createdEl = await tx.scriptElement.create({
            data: {
              screenplayId: clonedSp.id,
              sceneId: mappedSceneId,
              type: el.type,
              content: el.content,
              sortOrder: el.sortOrder,
              formattingAttrsJson: el.formattingAttrsJson,
            },
          });
          clonedElementsSnapshot.push({
            id: createdEl.id,
            type: createdEl.type,
            content: createdEl.content,
            sceneId: createdEl.sceneId,
          });
        }

        const v1 = await tx.screenplayVersion.create({
          data: {
            screenplayId: clonedSp.id,
            versionNumber: 1,
            label: "Draft 1",
            isCurrent: true,
            snapshotJson: JSON.stringify(clonedElementsSnapshot),
          },
        });
        await tx.screenplay.update({
          where: { id: clonedSp.id },
          data: { currentVersionId: v1.id },
        });
      }

      // Clone StoryStructures, Beats, TimelineEvents
      for (const st of source.structures) {
        const clonedSt = await tx.storyStructure.create({
          data: {
            projectId: newProject.id,
            episodeId: st.episodeId ? episodeIdMap.get(st.episodeId) ?? null : null,
            templateType: st.templateType,
            name: st.name,
            description: st.description,
            sectionsJson: st.sectionsJson,
          },
        });
        structureIdMap.set(st.id, clonedSt.id);
      }

      for (const beat of source.beats) {
        await tx.storyBeat.create({
          data: {
            projectId: newProject.id,
            storyStructureId: beat.storyStructureId
              ? structureIdMap.get(beat.storyStructureId) ?? null
              : null,
            episodeId: beat.episodeId ? episodeIdMap.get(beat.episodeId) ?? null : null,
            sceneId: beat.sceneId ? sceneIdMap.get(beat.sceneId) ?? null : null,
            sectionKey: beat.sectionKey,
            title: beat.title,
            description: beat.description,
            storyFunction: beat.storyFunction,
            conflict: beat.conflict,
            emotionalChange: beat.emotionalChange,
            characterIdsJson: remapIdArrayJson(beat.characterIdsJson, charIdMap),
            sortOrder: beat.sortOrder,
          },
        });
      }

      for (const ev of source.timelineEvents) {
        await tx.timelineEvent.create({
          data: {
            projectId: newProject.id,
            episodeId: ev.episodeId ? episodeIdMap.get(ev.episodeId) ?? null : null,
            sceneId: ev.sceneId ? sceneIdMap.get(ev.sceneId) ?? null : null,
            title: ev.title,
            description: ev.description,
            storyDateLabel: ev.storyDateLabel,
            chronologyOrder: ev.chronologyOrder,
            narrativeOrder: ev.narrativeOrder,
            location: ev.location,
            characterIdsJson: remapIdArrayJson(ev.characterIdsJson, charIdMap),
            storylineTrack: ev.storylineTrack,
            notes: ev.notes,
          },
        });
      }

      // Clone Documents & Notes
      for (const doc of source.documents) {
        const clonedDoc = await tx.document.create({
          data: {
            workspaceId: workspace.id,
            projectId: newProject.id,
            episodeId: doc.episodeId ? episodeIdMap.get(doc.episodeId) ?? null : null,
            characterId: doc.characterId ? charIdMap.get(doc.characterId) ?? null : null,
            sceneId: doc.sceneId ? sceneIdMap.get(doc.sceneId) ?? null : null,
            docType: doc.docType,
            title: doc.title,
            content: doc.content,
            formatMetaJson: doc.formatMetaJson,
            currentRevision: 1,
          },
        });
        await tx.documentVersion.create({
          data: {
            documentId: clonedDoc.id,
            versionNumber: 1,
            label: "Initial copy",
            content: doc.content,
          },
        });
      }

      for (const note of source.notes) {
        await tx.note.create({
          data: {
            workspaceId: workspace.id,
            projectId: newProject.id,
            episodeId: note.episodeId ? episodeIdMap.get(note.episodeId) ?? null : null,
            characterId: note.characterId ? charIdMap.get(note.characterId) ?? null : null,
            sceneId: note.sceneId ? sceneIdMap.get(note.sceneId) ?? null : null,
            storyElementId: note.storyElementId
              ? storyElementIdMap.get(note.storyElementId) ?? null
              : null,
            title: note.title,
            content: note.content,
            chapterOrAct: note.chapterOrAct,
            sourceUrl: note.sourceUrl,
            sourceCitation: note.sourceCitation,
            category: note.category,
          },
        });
      }

      return tx.project.findUniqueOrThrow({
        where: { id: newProject.id },
        include: {
          settings: true,
          screenplays: true,
          seasons: { include: { episodes: true } },
          documents: true,
        },
      });
    });

    return apiOk({ project: duplicated }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
