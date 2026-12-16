import { notFound, redirect } from "next/navigation";
import { EpisodeWorkspaceClient } from "@/components/series/EpisodeWorkspaceClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export default async function EpisodeWorkspacePage({
  params,
}: {
  params: Promise<{ id: string; episodeId: string }>;
}) {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const { id, episodeId } = await params;

  const episode = await prisma.episode.findFirst({
    where: {
      id: episodeId,
      projectId: id,
      deletedAt: null,
      project: { workspaceId: ctx.workspace.id, deletedAt: null },
    },
    select: { id: true },
  });
  if (!episode) notFound();

  return (
    <EpisodeWorkspaceClient
      user={ctx.user}
      workspace={ctx.workspace}
      projectId={id}
      episodeId={episode.id}
    />
  );
}
