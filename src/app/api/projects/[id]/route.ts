import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  FONT_FAMILIES,
  HEADING_STYLE_RULES,
  MarginsSchema,
  PAPER_SIZES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  SCENE_NUMBERING_RULES,
  SCRIPT_FORMATS,
  STRUCTURE_TYPES,
  VietnameseFormatConfigSchema,
} from "@/lib/domain/enums";
import { deleteStoredFile } from "@/lib/security/storage";

const UpdateProjectSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  projectType: z.enum(PROJECT_TYPES).optional(),
  genre: z.string().trim().max(120).optional(),
  writingLanguage: z.string().trim().max(40).optional(),
  targetMarket: z.string().trim().max(120).optional(),
  scriptFormat: z.enum(SCRIPT_FORMATS).optional(),
  shortDescription: z.string().trim().max(2000).optional(),
  logline: z.string().trim().max(1000).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  structureType: z.enum(STRUCTURE_TYPES).optional(),
  customStructureJson: z.string().max(10000).optional(),
  coverImageAttachmentId: z.string().nullable().optional(),
  settings: z
    .object({
      paperSize: z.enum(PAPER_SIZES).optional(),
      fontFamily: z.enum(FONT_FAMILIES).optional(),
      fontSizePt: z.number().int().min(8).max(24).optional(),
      lineHeight: z.number().min(0.8).max(2.5).optional(),
      margins: MarginsSchema.optional(),
      sceneNumberingRule: z.enum(SCENE_NUMBERING_RULES).optional(),
      headingStyleRule: z.enum(HEADING_STYLE_RULES).optional(),
      minutesPerPageEstimate: z.number().min(0.2).max(5).optional(),
      vietnameseFormatConfig: VietnameseFormatConfigSchema.optional(),
    })
    .optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id },
      select: { id: true },
    });
    if (!existing) {
      return apiError("Project not found", 404);
    }

    const project = await prisma.project.update({
      where: { id: existing.id },
      data: { lastOpenedAt: new Date() },
      include: {
        settings: true,
        screenplays: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
        },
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
        documents: {
          where: { deletedAt: null, isArchived: false },
          orderBy: { updatedAt: "desc" },
        },
      },
    });

    return apiOk({ project });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id },
      include: { settings: true },
    });
    if (!existing) {
      return apiError("Project not found", 404);
    }

    const body = await request.json();
    const input = UpdateProjectSchema.parse(body);

    if (input.coverImageAttachmentId) {
      const att = await prisma.attachment.findFirst({
        where: {
          id: input.coverImageAttachmentId,
          workspaceId: workspace.id,
        },
        select: { id: true },
      });
      if (!att) {
        return apiError("Attachment not found", 404);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.projectType !== undefined
            ? { projectType: input.projectType }
            : {}),
          ...(input.genre !== undefined ? { genre: input.genre } : {}),
          ...(input.writingLanguage !== undefined
            ? { writingLanguage: input.writingLanguage }
            : {}),
          ...(input.targetMarket !== undefined
            ? { targetMarket: input.targetMarket }
            : {}),
          ...(input.scriptFormat !== undefined
            ? { scriptFormat: input.scriptFormat }
            : {}),
          ...(input.shortDescription !== undefined
            ? { shortDescription: input.shortDescription }
            : {}),
          ...(input.logline !== undefined ? { logline: input.logline } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.structureType !== undefined
            ? { structureType: input.structureType }
            : {}),
          ...(input.customStructureJson !== undefined
            ? { customStructureJson: input.customStructureJson }
            : {}),
          ...(input.coverImageAttachmentId !== undefined
            ? { coverImageAttachmentId: input.coverImageAttachmentId }
            : {}),
        },
      });

      if (input.settings) {
        const s = input.settings;
        await tx.projectSettings.upsert({
          where: { projectId: existing.id },
          create: {
            projectId: existing.id,
            paperSize: s.paperSize ?? "us_letter",
            fontFamily: s.fontFamily ?? "courier_prime",
            fontSizePt: s.fontSizePt ?? 12,
            lineHeight: s.lineHeight ?? 1.0,
            marginsJson: s.margins ? JSON.stringify(s.margins) : "{}",
            sceneNumberingRule: s.sceneNumberingRule ?? "auto_numeric",
            headingStyleRule: s.headingStyleRule ?? "uppercase",
            minutesPerPageEstimate: s.minutesPerPageEstimate ?? 1.0,
            vietnameseFormatConfigJson: s.vietnameseFormatConfig
              ? JSON.stringify(s.vietnameseFormatConfig)
              : "{}",
          },
          update: {
            ...(s.paperSize !== undefined ? { paperSize: s.paperSize } : {}),
            ...(s.fontFamily !== undefined ? { fontFamily: s.fontFamily } : {}),
            ...(s.fontSizePt !== undefined ? { fontSizePt: s.fontSizePt } : {}),
            ...(s.lineHeight !== undefined ? { lineHeight: s.lineHeight } : {}),
            ...(s.margins !== undefined
              ? { marginsJson: JSON.stringify(s.margins) }
              : {}),
            ...(s.sceneNumberingRule !== undefined
              ? { sceneNumberingRule: s.sceneNumberingRule }
              : {}),
            ...(s.headingStyleRule !== undefined
              ? { headingStyleRule: s.headingStyleRule }
              : {}),
            ...(s.minutesPerPageEstimate !== undefined
              ? { minutesPerPageEstimate: s.minutesPerPageEstimate }
              : {}),
            ...(s.vietnameseFormatConfig !== undefined
              ? {
                  vietnameseFormatConfigJson: JSON.stringify(
                    s.vietnameseFormatConfig
                  ),
                }
              : {}),
          },
        });
      }

      return tx.project.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          settings: true,
          screenplays: { where: { deletedAt: null } },
          seasons: { where: { deletedAt: null } },
          documents: {
            where: { deletedAt: null, isArchived: false },
            orderBy: { updatedAt: "desc" },
          },
        },
      });
    });

    return apiOk({ project: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";

    const existing = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id },
      include: {
        attachments: true,
      },
    });
    if (!existing) {
      return apiError("Project not found", 404);
    }

    if (!permanent) {
      const updated = await prisma.project.update({
        where: { id: existing.id },
        data: { deletedAt: new Date() },
      });
      return apiOk({ deleted: true, permanent: false, project: updated });
    }

    const attachmentsToClean = existing.attachments;
    await prisma.project.delete({
      where: { id: existing.id },
    });

    for (const att of attachmentsToClean) {
      await prisma.attachment.deleteMany({ where: { id: att.id } });
      await deleteStoredFile(att.storagePath);
    }

    return apiOk({ deleted: true, permanent: true });
  } catch (err) {
    return handleApiError(err);
  }
}
