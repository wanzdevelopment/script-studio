import { notFound, redirect } from "next/navigation";
import { StoryDevelopmentHub } from "@/components/story/StoryDevelopmentHub";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export default async function ProjectStoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const { id } = await params;
  const { tab } = await searchParams;

  const project = await prisma.project.findFirst({
    where: { id, workspaceId: ctx.workspace.id, deletedAt: null },
    select: {
      id: true,
      title: true,
      screenplays: {
        where: { deletedAt: null },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { id: true },
      },
    },
  });
  if (!project) notFound();

  const validTabs = [
    "logline",
    "bible",
    "characters",
    "structure",
    "beats",
    "timeline",
    "notes",
  ] as const;
  const initialTab = validTabs.includes(tab as (typeof validTabs)[number])
    ? (tab as (typeof validTabs)[number])
    : "logline";

  return (
    <StoryDevelopmentHub
      user={ctx.user}
      workspace={ctx.workspace}
      project={{ id: project.id, title: project.title }}
      primaryScreenplayId={project.screenplays[0]?.id ?? null}
      initialTab={initialTab}
    />
  );
}
