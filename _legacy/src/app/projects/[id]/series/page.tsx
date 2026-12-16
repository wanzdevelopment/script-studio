import { notFound, redirect } from "next/navigation";
import { SeriesHubClient } from "@/components/series/SeriesHubClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export default async function ProjectSeriesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const { id } = await params;

  const project = await prisma.project.findFirst({
    where: { id, workspaceId: ctx.workspace.id, deletedAt: null },
    select: { id: true, title: true },
  });
  if (!project) notFound();

  return (
    <SeriesHubClient
      user={ctx.user}
      workspace={ctx.workspace}
      project={project}
    />
  );
}
