import { redirect } from "next/navigation";
import { GlobalSearchClient } from "@/components/search/GlobalSearchClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export default async function SearchPage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const projects = await prisma.project.findMany({
    where: { workspaceId: ctx.workspace.id, deletedAt: null },
    select: { id: true, title: true },
    orderBy: { title: "asc" },
  });

  return (
    <GlobalSearchClient
      user={ctx.user}
      workspace={ctx.workspace}
      projects={projects}
    />
  );
}
