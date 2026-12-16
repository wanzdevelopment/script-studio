import crypto from "node:crypto";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import { parseSceneHeading } from "@/lib/screenplay/formatting";
import { paginateScreenplay } from "@/lib/screenplay/pagination";
import type { ParsedElementDraft } from "@/lib/screenplay/parser";
import {
  normalizeElementType,
  resolveScreenplaySettings,
} from "@/lib/screenplay/server";

const CommitImportSchema = z.object({
  importJobId: z.string().trim().min(1),
  projectId: z.string().trim().min(1),
  mode: z.enum(["new_screenplay", "replace_screenplay"]).default("new_screenplay"),
  screenplayTitle: z.string().trim().max(200).optional(),
  targetScreenplayId: z.string().trim().optional(),
});

export async function POST(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const body = await request.json();
    const input = CommitImportSchema.parse(body);

    const [job, project] = await Promise.all([
      prisma.importJob.findFirst({
        where: { id: input.importJobId, workspaceId: workspace.id },
      }),
      prisma.project.findFirst({
        where: { id: input.projectId, workspaceId: workspace.id, deletedAt: null },
        include: { settings: true },
      }),
    ]);

    if (!job) return apiError("Import job not found", 404);
    if (!project) return apiError("Project not found", 404);

    const summary = safeJsonParse<{ elements?: ParsedElementDraft[] }>(
      job.parsedSummaryJson,
      {}
    );
    const parsedElements = summary.elements ?? [];
    const settings = resolveScreenplaySettings(
      project.scriptFormat,
      project.settings
    );

    const screenplayId = await prisma.$transaction(async (tx) => {
      let targetSpId: string;

      if (input.mode === "replace_screenplay" && input.targetScreenplayId) {
        const existingSp = await tx.screenplay.findFirst({
          where: {
            id: input.targetScreenplayId,
            projectId: project.id,
            deletedAt: null,
          },
          include: {
            elements: { orderBy: { sortOrder: "asc" } },
            versions: { orderBy: { versionNumber: "desc" }, take: 1 },
          },
        });
        if (!existingSp) throw new Error("TARGET_SCREENPLAY_NOT_FOUND");

        // Non-destructive: auto-backup existing screenplay before replacing
        const nextVerNum = (existingSp.versions[0]?.versionNumber ?? 0) + 1;
        await tx.screenplayVersion.updateMany({
          where: { screenplayId: existingSp.id },
          data: { isCurrent: false },
        });
        await tx.screenplayVersion.create({
          data: {
            screenplayId: existingSp.id,
            versionNumber: nextVerNum,
            label: `Auto-backup (pre-import ${job.originalFileName})`,
            isCurrent: false,
            snapshotJson: JSON.stringify(
              existingSp.elements.map((e) => ({
                id: e.id,
                type: e.type,
                content: e.content,
                sceneId: e.sceneId,
              }))
            ),
          },
        });

        await tx.scriptElement.deleteMany({
          where: { screenplayId: existingSp.id },
        });
        await tx.scene.updateMany({
          where: { screenplayId: existingSp.id, deletedAt: null },
          data: { deletedAt: new Date() },
        });

        targetSpId = existingSp.id;
      } else {
        const baseName =
          input.screenplayTitle?.trim() ||
          job.originalFileName.replace(/\.[^.]+$/, "") ||
          `${project.title} (Imported)`;

        const createdSp = await tx.screenplay.create({
          data: {
            projectId: project.id,
            title: baseName,
            formatStandard: project.scriptFormat,
          },
        });
        targetSpId = createdSp.id;
      }

      // Build Scene + ScriptElement rows
      let currentSceneId: string | null = null;
      let sceneIdx = 0;

      const createdElements: Array<{
        id: string;
        type: string;
        content: string;
        sortOrder: number;
        sceneId: string | null;
      }> = [];

      for (let i = 0; i < parsedElements.length; i += 1) {
        const el = parsedElements[i];
        const normType = normalizeElementType(el.type);
        if (normType === "scene_heading") {
          const parsed = parseSceneHeading(el.content);
          const scene = await tx.scene.create({
            data: {
              screenplayId: targetSpId,
              sceneNumber: String(sceneIdx + 1),
              heading: el.content.trim(),
              intExt: parsed.intExt,
              location: parsed.location,
              timeOfDay: parsed.timeOfDay,
              sortOrder: sceneIdx,
            },
          });
          currentSceneId = scene.id;
          sceneIdx += 1;
        }

        createdElements.push({
          id: crypto.randomUUID(),
          type: normType,
          content: el.content,
          sortOrder: i,
          sceneId: currentSceneId,
        });
      }

      if (createdElements.length > 0) {
        await tx.scriptElement.createMany({
          data: createdElements.map((ce) => ({
            id: ce.id,
            screenplayId: targetSpId,
            sceneId: ce.sceneId,
            type: ce.type,
            content: ce.content,
            sortOrder: ce.sortOrder,
          })),
        });
      }

      const metrics = paginateScreenplay(
        createdElements.map((c) => ({
          id: c.id,
          type: normalizeElementType(c.type),
          content: c.content,
          sortOrder: c.sortOrder,
          sceneId: c.sceneId,
        })),
        settings
      );

      const latestVer = await tx.screenplayVersion.findFirst({
        where: { screenplayId: targetSpId },
        orderBy: { versionNumber: "desc" },
      });
      const verNum = (latestVer?.versionNumber ?? 0) + 1;

      const importedVer = await tx.screenplayVersion.create({
        data: {
          screenplayId: targetSpId,
          versionNumber: verNum,
          label: `Imported (${job.originalFileName})`,
          isCurrent: true,
          snapshotJson: JSON.stringify(
            createdElements.map((c) => ({
              id: c.id,
              type: c.type,
              content: c.content,
              sceneId: c.sceneId,
            }))
          ),
        },
      });

      await tx.screenplay.update({
        where: { id: targetSpId },
        data: {
          currentVersionId: importedVer.id,
          pageCount: metrics.pageCount,
          wordCount: metrics.wordCount,
          sceneCount: metrics.sceneCount,
          estimatedRuntimeMin: metrics.estimatedRuntimeMin,
        },
      });

      await tx.importJob.update({
        where: { id: job.id },
        data: {
          projectId: project.id,
          screenplayId: targetSpId,
          status: "completed",
          completedAt: new Date(),
        },
      });

      return targetSpId;
    });

    const screenplay = await prisma.screenplay.findUnique({
      where: { id: screenplayId },
    });

    return apiOk({ screenplay }, 201);
  } catch (err) {
    if (err instanceof Error && err.message === "TARGET_SCREENPLAY_NOT_FOUND") {
      return apiError("Target screenplay not found", 404);
    }
    return handleApiError(err);
  }
}
