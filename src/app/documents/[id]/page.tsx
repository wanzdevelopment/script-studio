import { notFound, redirect } from "next/navigation";
import { DocumentEditorClient } from "@/components/documents/DocumentEditorClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export default async function DocumentEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const { id } = await params;

  const [doc, projects] = await Promise.all([
    prisma.document.findFirst({
      where: { id, workspaceId: ctx.workspace.id },
      select: { id: true },
    }),
    prisma.project.findMany({
      where: { workspaceId: ctx.workspace.id, deletedAt: null },
      select: { id: true, title: true },
      orderBy: { title: "asc" },
    }),
  ]);

  if (!doc) notFound();

  return (
    <DocumentEditorClient
      documentId={doc.id}
      user={ctx.user}
      workspace={ctx.workspace}
      autosaveIntervalSec={ctx.user.autosaveIntervalSec}
      projects={projects}
    />
  );
}
