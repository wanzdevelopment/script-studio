import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { exportSectionsToDocx, exportScreenplayToDocx } from "@/lib/io/docx";
import { exportScreenplayToFdx } from "@/lib/io/fdx";
import { exportScreenplayToFountain } from "@/lib/io/fountain";
import { exportRichTextToPdf, exportScreenplayToPdf } from "@/lib/io/pdf";
import { exportProjectArchiveZip } from "@/lib/io/project-archive";
import {
  buildCharactersExportSections,
  buildStoryBibleExportSections,
} from "@/lib/io/story-export";
import {
  exportScreenplayToTxt,
  exportSectionsToTxt,
  type ExportTextSection,
} from "@/lib/io/txt";
import {
  normalizeElementType,
  resolveScreenplaySettings,
} from "@/lib/screenplay/server";

const ExportRequestSchema = z.object({
  scope: z
    .enum([
      "screenplay",
      "episode",
      "story_bible",
      "characters",
      "documents",
      "project",
    ])
    .default("screenplay"),
  format: z.enum(["pdf", "fdx", "fountain", "docx", "txt", "zip"]),
  projectId: z.string().trim().min(1),
  screenplayId: z.string().trim().optional(),
  episodeId: z.string().trim().optional(),
  documentIds: z.array(z.string().trim()).optional(),
});

function sanitizeFilename(raw: string): string {
  return (
    raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "export"
  );
}

export async function POST(request: Request) {
  try {
    const { user, workspace } = await requireAuth();
    const body = await request.json();
    const input = ExportRequestSchema.parse(body);

    const project = await prisma.project.findFirst({
      where: {
        id: input.projectId,
        workspaceId: workspace.id,
        deletedAt: null,
      },
      include: { settings: true },
    });
    if (!project) return apiError("Project not found", 404);

    let outBuffer: Buffer;
    let mimeType = "application/octet-stream";
    let fileName = `${sanitizeFilename(project.title)}.${input.format}`;

    if (input.scope === "project" || input.format === "zip") {
      const zipped = await exportProjectArchiveZip(
        project.id,
        workspace.id,
        user.displayName
      );
      outBuffer = zipped.buffer;
      mimeType = "application/zip";
      fileName = sanitizeFilename(zipped.fileName);
    } else if (input.scope === "screenplay" || input.scope === "episode") {
      const sp = await prisma.screenplay.findFirst({
        where: {
          projectId: project.id,
          deletedAt: null,
          ...(input.screenplayId ? { id: input.screenplayId } : {}),
          ...(input.scope === "episode" && input.episodeId
            ? { episodeId: input.episodeId }
            : {}),
        },
        include: {
          elements: { orderBy: { sortOrder: "asc" } },
        },
        orderBy: { createdAt: "asc" },
      });
      if (!sp) return apiError("Screenplay not found", 404);

      const settings = resolveScreenplaySettings(
        sp.formatStandard || project.scriptFormat,
        project.settings
      );
      const elements = sp.elements.map((el) => ({
        id: el.id,
        type: normalizeElementType(el.type),
        content: el.content,
        sortOrder: el.sortOrder,
        sceneId: el.sceneId,
      }));

      const base = sanitizeFilename(sp.title);
      if (input.format === "pdf") {
        const bytes = await exportScreenplayToPdf({
          title: sp.title,
          author: user.displayName,
          elements,
          settings,
        });
        outBuffer = Buffer.from(bytes);
        mimeType = "application/pdf";
        fileName = `${base}.pdf`;
      } else if (input.format === "fdx") {
        outBuffer = Buffer.from(
          exportScreenplayToFdx({ title: sp.title, elements }),
          "utf-8"
        );
        mimeType = "application/xml; charset=utf-8";
        fileName = `${base}.fdx`;
      } else if (input.format === "fountain") {
        outBuffer = Buffer.from(
          exportScreenplayToFountain({
            title: sp.title,
            author: user.displayName,
            elements,
          }),
          "utf-8"
        );
        mimeType = "text/plain; charset=utf-8";
        fileName = `${base}.fountain`;
      } else if (input.format === "docx") {
        outBuffer = await exportScreenplayToDocx({
          title: sp.title,
          author: user.displayName,
          elements,
          settings,
        });
        mimeType =
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        fileName = `${base}.docx`;
      } else {
        outBuffer = Buffer.from(
          exportScreenplayToTxt({ title: sp.title, elements, settings }),
          "utf-8"
        );
        mimeType = "text/plain; charset=utf-8";
        fileName = `${base}.txt`;
      }
    } else {
      // Story Bible, Characters, or Documents
      let docTitle = project.title;
      let sections: ExportTextSection[] = [];

      if (input.scope === "story_bible") {
        const res = await buildStoryBibleExportSections(project.id);
        docTitle = res.title;
        sections = res.sections;
      } else if (input.scope === "characters") {
        const res = await buildCharactersExportSections(
          project.id,
          workspace.id
        );
        docTitle = res.title;
        sections = res.sections;
      } else {
        const docs = await prisma.document.findMany({
          where: {
            workspaceId: workspace.id,
            projectId: project.id,
            deletedAt: null,
            ...(input.documentIds && input.documentIds.length > 0
              ? { id: { in: input.documentIds } }
              : {}),
          },
          orderBy: { updatedAt: "desc" },
        });
        docTitle = `${project.title} — Documents`;
        sections = docs.map((d) => ({
          heading: `${d.title} (${d.docType})`,
          body: d.content,
        }));
      }

      const base = sanitizeFilename(docTitle);
      if (input.format === "pdf") {
        outBuffer = Buffer.from(
          await exportRichTextToPdf({ title: docTitle, sections })
        );
        mimeType = "application/pdf";
        fileName = `${base}.pdf`;
      } else if (input.format === "docx") {
        outBuffer = await exportSectionsToDocx({ title: docTitle, sections });
        mimeType =
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        fileName = `${base}.docx`;
      } else {
        outBuffer = Buffer.from(
          exportSectionsToTxt({ title: docTitle, sections }),
          "utf-8"
        );
        mimeType = "text/plain; charset=utf-8";
        fileName = `${base}.txt`;
      }
    }

    await prisma.exportJob.create({
      data: {
        workspaceId: workspace.id,
        projectId: project.id,
        screenplayId: input.screenplayId || null,
        format: input.format,
        scope: input.scope,
        status: "completed",
        fileName,
        completedAt: new Date(),
      },
    });

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": String(outBuffer.byteLength),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
