import { BRAND_CONFIG } from "@/config/brand";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { isAllowedMimeType, saveUploadedFile } from "@/lib/security/storage";

export async function POST(request: Request) {
  try {
    const { workspace } = await requireAuth();
    const formData = await request.formData();
    const file = formData.get("file");
    const projectIdRaw = formData.get("projectId");
    const documentIdRaw = formData.get("documentId");
    const ideaIdRaw = formData.get("ideaId");
    const characterIdRaw = formData.get("characterId");
    const noteIdRaw = formData.get("noteId");
    const altTextRaw = formData.get("altText");

    if (!(file instanceof File)) {
      return apiError("File is required", 400);
    }

    if (!isAllowedMimeType(file.type)) {
      return apiError("Unsupported file type", 400);
    }

    if (file.size > BRAND_CONFIG.maxAttachmentBytes) {
      return apiError("File exceeds 10MB limit", 400);
    }

    const projectId =
      typeof projectIdRaw === "string" && projectIdRaw.trim()
        ? projectIdRaw.trim()
        : null;
    const documentId =
      typeof documentIdRaw === "string" && documentIdRaw.trim()
        ? documentIdRaw.trim()
        : null;
    const ideaId =
      typeof ideaIdRaw === "string" && ideaIdRaw.trim()
        ? ideaIdRaw.trim()
        : null;
    const characterId =
      typeof characterIdRaw === "string" && characterIdRaw.trim()
        ? characterIdRaw.trim()
        : null;
    const noteId =
      typeof noteIdRaw === "string" && noteIdRaw.trim()
        ? noteIdRaw.trim()
        : null;
    const altText =
      typeof altTextRaw === "string" ? altTextRaw.trim().slice(0, 200) : "";

    if (projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: projectId, workspaceId: workspace.id },
        select: { id: true },
      });
      if (!proj) return apiError("Project not found", 404);
    }

    if (documentId) {
      const doc = await prisma.document.findFirst({
        where: { id: documentId, workspaceId: workspace.id },
        select: { id: true },
      });
      if (!doc) return apiError("Document not found", 404);
    }

    if (ideaId) {
      const idea = await prisma.idea.findFirst({
        where: { id: ideaId, workspaceId: workspace.id },
        select: { id: true },
      });
      if (!idea) return apiError("Idea not found", 404);
    }

    if (characterId) {
      const ch = await prisma.character.findFirst({
        where: { id: characterId, workspaceId: workspace.id },
        select: { id: true },
      });
      if (!ch) return apiError("Character not found", 404);
    }

    if (noteId) {
      const n = await prisma.note.findFirst({
        where: { id: noteId, workspaceId: workspace.id },
        select: { id: true },
      });
      if (!n) return apiError("Note not found", 404);
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { storagePath } = await saveUploadedFile({
      workspaceId: workspace.id,
      mimeType: file.type,
      buffer,
    });

    const attachment = await prisma.attachment.create({
      data: {
        workspaceId: workspace.id,
        projectId,
        documentId,
        ideaId,
        characterId,
        noteId,
        fileName: file.name.slice(0, 200) || "attachment",
        mimeType: file.type,
        fileSize: buffer.byteLength,
        storagePath,
        altText,
      },
    });

    return apiOk({ attachment }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
