import { NextResponse } from "next/server";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { deleteStoredFile, readStoredFile } from "@/lib/security/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const attachment = await prisma.attachment.findFirst({
      where: { id, workspaceId: workspace.id },
    });
    if (!attachment) {
      return apiError("Attachment not found", 404);
    }

    const buffer = await readStoredFile(attachment.storagePath);
    const safeFilename = attachment.fileName.replace(/["\r\n]/g, "_");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(buffer.byteLength),
        "Content-Disposition": `inline; filename="${safeFilename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const attachment = await prisma.attachment.findFirst({
      where: { id, workspaceId: workspace.id },
    });
    if (!attachment) {
      return apiError("Attachment not found", 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.project.updateMany({
        where: { coverImageAttachmentId: attachment.id },
        data: { coverImageAttachmentId: null },
      });
      await tx.attachment.delete({ where: { id: attachment.id } });
    });

    await deleteStoredFile(attachment.storagePath);

    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
