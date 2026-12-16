import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { SCRIPT_ELEMENT_TYPES } from "@/lib/domain/enums";
import { parseSceneHeading } from "@/lib/screenplay/formatting";
import { paginateScreenplay } from "@/lib/screenplay/pagination";
import {
  loadScreenplayWorkspacePayload,
  resolveScreenplaySettings,
} from "@/lib/screenplay/server";
import type { ClientScriptElement } from "@/lib/screenplay/types";

const ElementInputSchema = z.object({
  id: z.string().trim().min(1).max(100),
  type: z.enum(SCRIPT_ELEMENT_TYPES),
  content: z.string().max(50000),
  sceneId: z.string().nullable().optional(),
  formattingAttrs: z.record(z.unknown()).optional(),
});

const SaveContentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  elements: z.array(ElementInputSchema).max(20000),
  expectedUpdatedAt: z.string().optional(),
  forceOverwrite: z.boolean().optional().default(false),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.screenplay.findFirst({
      where: {
        id,
        deletedAt: null,
        project: { workspaceId: workspace.id, deletedAt: null },
      },
      include: {
        project: { include: { settings: true } },
        scenes: true,
        elements: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!existing) return apiError("Screenplay not found", 404);

    const body = await request.json();
    const input = SaveContentSchema.parse(body);

    // Conflict detection (non-destructive)
    if (input.expectedUpdatedAt && !input.forceOverwrite) {
      const expectedMs = new Date(input.expectedUpdatedAt).getTime();
      const serverMs = existing.updatedAt.getTime();
      if (!Number.isNaN(expectedMs) && serverMs > expectedMs) {
        return NextResponse.json(
          {
            error: "SYNC_CONFLICT",
            serverUpdatedAt: existing.updatedAt.toISOString(),
            serverElementCount: existing.elements.length,
            serverWordCount: existing.wordCount,
            serverElements: existing.elements.map((e) => ({
              id: e.id,
              type: e.type,
              content: e.content,
              sortOrder: e.sortOrder,
              sceneId: e.sceneId,
            })),
          },
          { status: 409 }
        );
      }
    }

    const resolvedSettings = resolveScreenplaySettings(
      existing.formatStandard || existing.project.scriptFormat,
      existing.project.settings
    );

    const existingSceneMap = new Map(existing.scenes.map((s) => [s.id, s]));
    const ownedElementIds = new Set(existing.elements.map((e) => e.id));
    const idRemap: Record<string, string> = {};

    await prisma.$transaction(async (tx) => {
      // Detect any incoming element IDs that already belong to another screenplay (cross-screenplay PK collision)
      const foreignCandidates = Array.from(
        new Set(
          input.elements
            .map((e) => e.id)
            .filter((eid) => !ownedElementIds.has(eid))
        )
      );
      const collidingIds = new Set<string>();
      if (foreignCandidates.length > 0) {
        const clashes = await tx.scriptElement.findMany({
          where: {
            id: { in: foreignCandidates },
            screenplayId: { not: existing.id },
          },
          select: { id: true },
        });
        clashes.forEach((c) => collidingIds.add(c.id));
      }

      const seenElementIds = new Set<string>();
      const seenSceneIds = new Set<string>();
      let currentSceneId: string | null = null;
      let sceneOrder = 0;

      const resolvedElements: Array<{
        id: string;
        type: (typeof SCRIPT_ELEMENT_TYPES)[number];
        content: string;
        sortOrder: number;
        sceneId: string | null;
        formattingAttrsJson: string;
      }> = [];

      for (let i = 0; i < input.elements.length; i += 1) {
        const el = input.elements[i];
        let safeElementId = el.id;
        if (seenElementIds.has(safeElementId) || collidingIds.has(safeElementId)) {
          safeElementId = crypto.randomUUID();
          idRemap[el.id] = safeElementId;
        }
        seenElementIds.add(safeElementId);

        if (el.type === "scene_heading") {
          const parsed = parseSceneHeading(el.content);
          const candidateSceneId =
            el.sceneId &&
            existingSceneMap.has(el.sceneId) &&
            !seenSceneIds.has(el.sceneId)
              ? el.sceneId
              : null;

          const sceneNumStr =
            resolvedSettings.sceneNumberingRule === "auto_numeric"
              ? String(sceneOrder + 1)
              : candidateSceneId
                ? existingSceneMap.get(candidateSceneId)!.sceneNumber
                : String(sceneOrder + 1);

          if (candidateSceneId) {
            await tx.scene.update({
              where: { id: candidateSceneId },
              data: {
                heading: el.content.trim(),
                intExt: parsed.intExt,
                location: parsed.location,
                timeOfDay: parsed.timeOfDay,
                sceneNumber: sceneNumStr,
                sortOrder: sceneOrder,
                deletedAt: null,
              },
            });
            currentSceneId = candidateSceneId;
          } else {
            const createdScene = await tx.scene.create({
              data: {
                screenplayId: existing.id,
                heading: el.content.trim(),
                intExt: parsed.intExt,
                location: parsed.location,
                timeOfDay: parsed.timeOfDay,
                sceneNumber: sceneNumStr,
                sortOrder: sceneOrder,
              },
            });
            currentSceneId = createdScene.id;
          }

          seenSceneIds.add(currentSceneId);
          sceneOrder += 1;
        }

        resolvedElements.push({
          id: safeElementId,
          type: el.type,
          content: el.content,
          sortOrder: i,
          sceneId: currentSceneId,
          formattingAttrsJson: JSON.stringify(el.formattingAttrs ?? {}),
        });
      }

      // Soft-delete scenes no longer in document (keeps Undo/Restore safe)
      const orphanSceneIds = existing.scenes
        .filter((s) => !seenSceneIds.has(s.id) && s.deletedAt === null)
        .map((s) => s.id);
      if (orphanSceneIds.length > 0) {
        await tx.scene.updateMany({
          where: { id: { in: orphanSceneIds } },
          data: { deletedAt: new Date() },
        });
      }

      // Sync ScriptElement rows atomically (preserve IDs where possible)
      await tx.scriptElement.deleteMany({
        where: { screenplayId: existing.id },
      });

      if (resolvedElements.length > 0) {
        await tx.scriptElement.createMany({
          data: resolvedElements.map((re) => ({
            id: re.id,
            screenplayId: existing.id,
            sceneId: re.sceneId,
            type: re.type,
            content: re.content,
            sortOrder: re.sortOrder,
            formattingAttrsJson: re.formattingAttrsJson,
          })),
        });
      }

      const clientElementsForMetrics: ClientScriptElement[] =
        resolvedElements.map((re) => ({
          id: re.id,
          type: re.type,
          content: re.content,
          sortOrder: re.sortOrder,
          sceneId: re.sceneId,
        }));

      const metrics = paginateScreenplay(
        clientElementsForMetrics,
        resolvedSettings
      );

      await tx.screenplay.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          pageCount: metrics.pageCount,
          wordCount: metrics.wordCount,
          sceneCount: metrics.sceneCount,
          estimatedRuntimeMin: metrics.estimatedRuntimeMin,
        },
      });
    });

    const payload = await loadScreenplayWorkspacePayload(
      existing.id,
      workspace.id
    );
    return apiOk({
      ...payload,
      ...(Object.keys(idRemap).length > 0 ? { idRemap } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
