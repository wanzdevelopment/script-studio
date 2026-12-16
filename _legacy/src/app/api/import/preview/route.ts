import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { parseDocxToElements } from "@/lib/io/docx";
import { parseFdxToElements } from "@/lib/io/fdx";
import { parseFountainToElements } from "@/lib/io/fountain";
import { extractPdfTextToElements } from "@/lib/io/pdf";
import {
  parsePastedTextToElements,
  type ParsedElementDraft,
} from "@/lib/screenplay/parser";

function detectFormat(fileName: string): "fountain" | "fdx" | "docx" | "txt" | "pdf" | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".fountain")) return "fountain";
  if (lower.endsWith(".fdx")) return "fdx";
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".txt")) return "txt";
  if (lower.endsWith(".pdf")) return "pdf";
  return null;
}

export async function POST(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const formData = await request.formData();
    const file = formData.get("file");
    const projectIdRaw = formData.get("projectId");

    if (!(file instanceof File)) {
      return apiError("File is required", 400);
    }
    if (file.size > 15 * 1024 * 1024) {
      return apiError("File exceeds 15MB import limit", 400);
    }

    const format = detectFormat(file.name);
    if (!format) {
      return apiError("Unsupported import format (.fountain, .fdx, .docx, .txt, .pdf)", 400);
    }

    const projectId =
      typeof projectIdRaw === "string" && projectIdRaw.trim()
        ? projectIdRaw.trim()
        : null;
    if (projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: projectId, workspaceId: workspace.id, deletedAt: null },
        select: { id: true },
      });
      if (!proj) return apiError("Project not found", 404);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let elements: ParsedElementDraft[] = [];
    let warning: string | null = null;

    if (format === "fountain") {
      elements = parseFountainToElements(buffer.toString("utf-8"));
    } else if (format === "fdx") {
      elements = parseFdxToElements(buffer.toString("utf-8"));
    } else if (format === "docx") {
      elements = await parseDocxToElements(buffer);
    } else if (format === "pdf") {
      const extracted = await extractPdfTextToElements(buffer);
      elements = extracted.elements;
      warning = extracted.warning;
    } else {
      elements = parsePastedTextToElements(buffer.toString("utf-8"));
    }

    const sceneCount = elements.filter((e) => e.type === "scene_heading").length;
    const wordCount = elements.reduce((sum, e) => {
      const t = e.content.trim();
      return sum + (t ? t.split(/\s+/).length : 0);
    }, 0);

    const job = await prisma.importJob.create({
      data: {
        workspaceId: workspace.id,
        projectId,
        format,
        originalFileName: file.name.slice(0, 200),
        status: "previewed",
        parsedSummaryJson: JSON.stringify({
          warning,
          elements,
        }),
      },
    });

    return apiOk({
      importJobId: job.id,
      format,
      originalFileName: job.originalFileName,
      elementCount: elements.length,
      sceneCount,
      wordCount,
      warning,
      previewElements: elements.slice(0, 200),
    });
  } catch (err) {
    if (err instanceof Error && err.message === "INVALID_FDX_STRUCTURE") {
      return apiError("Invalid Final Draft XML structure", 400);
    }
    return handleApiError(err);
  }
}
