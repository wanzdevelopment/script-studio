import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import {
  CharacterDevelopmentProfileSchema,
  CharacterPhysicalProfileSchema,
  CharacterPsychologicalProfileSchema,
  type StoryBibleCustomSection,
} from "@/lib/story/templates";
import type { ExportTextSection } from "./txt";

export async function buildStoryBibleExportSections(
  projectId: string
): Promise<{ title: string; sections: ExportTextSection[] }> {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    include: {
      storyBible: true,
      storyElements: {
        where: { deletedAt: null },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  const sb = project.storyBible;
  const sections: ExportTextSection[] = [];

  if (project.logline) {
    sections.push({ heading: "Logline", body: project.logline });
  }
  if (sb) {
    const pairs: Array<[string, string]> = [
      ["World Overview", sb.worldOverview],
      ["Spatial Setting", sb.spatialSetting],
      ["Temporal Setting", sb.temporalSetting],
      ["History", sb.history],
      ["World Rules", sb.worldRules],
      ["Culture", sb.culture],
      ["Society", sb.society],
      ["Politics", sb.politics],
      ["Science & Technology", sb.scienceTech],
      ["Special Laws", sb.specialLaws],
      ["Main Theme", sb.mainTheme],
      ["Sub-themes", sb.subThemes],
      ["Message", sb.message],
      ["Ideological Conflict", sb.ideologicalConflict],
      ["Story Rules", sb.storyRules],
      ["Power Limits", sb.powerLimits],
      ["Supernatural Laws", sb.supernaturalLaws],
      ["Special Conditions", sb.specialConditions],
      ["Non-negotiable Canon", sb.nonNegotiableCanon],
    ];
    for (const [heading, body] of pairs) {
      if (body.trim()) sections.push({ heading, body });
    }
    const custom = safeJsonParse<StoryBibleCustomSection[]>(
      sb.customSectionsJson,
      []
    );
    for (const cs of custom) {
      if (cs.title.trim() || cs.content.trim()) {
        sections.push({ heading: cs.title || "Custom Section", body: cs.content });
      }
    }
  }

  for (const el of project.storyElements) {
    sections.push({
      heading: `[${el.category.toUpperCase()}] ${el.title}`,
      body: [el.summary, el.content].filter(Boolean).join("\n\n"),
    });
  }

  return {
    title: `${project.title} — Story Bible`,
    sections,
  };
}

export async function buildCharactersExportSections(
  projectId: string,
  workspaceId: string
): Promise<{ title: string; sections: ExportTextSection[] }> {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { title: true },
  });

  const characters = await prisma.character.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      OR: [
        { projectId },
        { projectAppearances: { some: { projectId } } },
      ],
    },
    orderBy: { name: "asc" },
  });

  const sections: ExportTextSection[] = characters.map((c) => {
    const phys = CharacterPhysicalProfileSchema.parse(
      safeJsonParse(c.physicalProfileJson, {})
    );
    const psych = CharacterPsychologicalProfileSchema.parse(
      safeJsonParse(c.psychologicalProfileJson, {})
    );
    const dev = CharacterDevelopmentProfileSchema.parse(
      safeJsonParse(c.developmentProfileJson, {})
    );

    const lines = [
      `Role: ${c.role}`,
      c.nickname ? `Nickname: ${c.nickname}` : "",
      c.age ? `Age: ${c.age}` : "",
      c.gender ? `Gender: ${c.gender}` : "",
      c.occupation ? `Occupation: ${c.occupation}` : "",
      phys.appearance ? `Appearance: ${phys.appearance}` : "",
      psych.personality ? `Personality: ${psych.personality}` : "",
      psych.desires ? `Desires: ${psych.desires}` : "",
      psych.needs ? `Needs: ${psych.needs}` : "",
      psych.internalConflict ? `Internal Conflict: ${psych.internalConflict}` : "",
      dev.backstory ? `Backstory: ${dev.backstory}` : "",
      dev.motivation ? `Motivation: ${dev.motivation}` : "",
      dev.characterArc ? `Character Arc: ${dev.characterArc}` : "",
    ].filter(Boolean);

    return {
      heading: c.name,
      body: lines.join("\n"),
    };
  });

  return {
    title: `${project.title} — Character Profiles`,
    sections,
  };
}
