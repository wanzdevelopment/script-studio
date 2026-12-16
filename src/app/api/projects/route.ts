import { z } from "zod";
import { apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  buildDefaultProjectSettings,
  defaultStructureForProjectType,
  FONT_FAMILIES,
  isEpisodicProjectType,
  PAPER_SIZES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  SCRIPT_FORMATS,
  type FontFamily,
  type PaperSize,
} from "@/lib/domain/enums";

const CreateProjectSchema = z.object({
  title: z.string().trim().min(1).max(200),
  projectType: z.enum(PROJECT_TYPES).default("feature_film"),
  genre: z.string().trim().max(120).optional().default(""),
  writingLanguage: z.string().trim().max(40).optional(),
  targetMarket: z.string().trim().max(120).optional().default(""),
  scriptFormat: z.enum(SCRIPT_FORMATS).optional(),
  shortDescription: z.string().trim().max(2000).optional().default(""),
  logline: z.string().trim().max(1000).optional().default(""),
  status: z.enum(PROJECT_STATUSES).optional().default("idea"),
});

export async function GET(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const { searchParams } = new URL(request.url);

    const q = (searchParams.get("q") || "").trim();
    const projectType = searchParams.get("projectType") || "";
    const status = searchParams.get("status") || "";
    const sort = searchParams.get("sort") || "updated_desc";
    const archived = searchParams.get("archived") === "true";

    const orderBy =
      sort === "created_desc"
        ? ({ createdAt: "desc" } as const)
        : sort === "title_asc"
          ? ({ title: "asc" } as const)
          : ({ updatedAt: "desc" } as const);

    const projects = await prisma.project.findMany({
      where: {
        workspaceId: workspace.id,
        deletedAt: null,
        isArchived: archived,
        ...(projectType && projectType !== "all" ? { projectType } : {}),
        ...(status && status !== "all" ? { status } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q } },
                { genre: { contains: q } },
                { logline: { contains: q } },
                { shortDescription: { contains: q } },
              ],
            }
          : {}),
      },
      include: {
        _count: {
          select: {
            documents: { where: { deletedAt: null, isArchived: false } },
            screenplays: { where: { deletedAt: null } },
            seasons: { where: { deletedAt: null } },
          },
        },
      },
      orderBy,
    });

    return apiOk({ projects });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user, workspace } = await requireAuth();
    const body = await request.json();
    const input = CreateProjectSchema.parse(body);

    const resolvedFormat =
      input.scriptFormat ??
      (user.defaultScriptFormat === "vietnamese_custom"
        ? "vietnamese_custom"
        : "international");
    const resolvedWritingLang =
      input.writingLanguage?.trim() || user.defaultWritingLanguage || "vi";
    const structureType = defaultStructureForProjectType(input.projectType);
    const defaultSettings = buildDefaultProjectSettings(resolvedFormat);

    // Apply user's default paper size & font when matching their default format
    // or explicitly customized away from schema defaults (preserving A4/Courier New for fresh VN projects).
    if (
      (PAPER_SIZES as readonly string[]).includes(user.defaultPaperSize) &&
      (resolvedFormat === user.defaultScriptFormat ||
        user.defaultPaperSize !== "us_letter")
    ) {
      defaultSettings.paperSize = user.defaultPaperSize as PaperSize;
    }
    if (
      (FONT_FAMILIES as readonly string[]).includes(user.defaultFont) &&
      (resolvedFormat === user.defaultScriptFormat ||
        user.defaultFont !== "courier_prime")
    ) {
      defaultSettings.fontFamily = user.defaultFont as FontFamily;
    }

    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          workspaceId: workspace.id,
          title: input.title,
          projectType: input.projectType,
          genre: input.genre,
          writingLanguage: resolvedWritingLang,
          targetMarket: input.targetMarket,
          scriptFormat: resolvedFormat,
          shortDescription: input.shortDescription,
          logline: input.logline,
          status: input.status,
          structureType,
          lastOpenedAt: new Date(),
        },
      });

      await tx.projectSettings.create({
        data: {
          projectId: created.id,
          ...defaultSettings,
        },
      });

      await tx.storyBible.create({
        data: {
          projectId: created.id,
        },
      });

      if (isEpisodicProjectType(input.projectType)) {
        await tx.season.create({
          data: {
            projectId: created.id,
            seasonNumber: 1,
            title: resolvedWritingLang === "en" ? "Season 1" : "Mùa 1",
            sortOrder: 1,
          },
        });
      } else {
        const screenplay = await tx.screenplay.create({
          data: {
            projectId: created.id,
            title: input.title,
            formatStandard: resolvedFormat,
          },
        });

        const version = await tx.screenplayVersion.create({
          data: {
            screenplayId: screenplay.id,
            versionNumber: 1,
            label: "Draft 1",
            isCurrent: true,
            snapshotJson: "[]",
          },
        });

        await tx.screenplay.update({
          where: { id: screenplay.id },
          data: { currentVersionId: version.id },
        });
      }

      return tx.project.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          settings: true,
          screenplays: true,
          seasons: true,
        },
      });
    });

    return apiOk({ project }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
