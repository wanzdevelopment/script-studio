import { redirect } from "next/navigation";
import { DocumentsListClient } from "@/components/documents/DocumentsListClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export default async function DocumentsPage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const projects = await prisma.project.findMany({
    where: { workspaceId: ctx.workspace.id, deletedAt: null },
    select: { id: true, title: true },
    orderBy: { title: "asc" },
  });

  return (
    <DocumentsListClient
      user={ctx.user}
      workspace={ctx.workspace}
      projects={projects}
    />
  );
}
