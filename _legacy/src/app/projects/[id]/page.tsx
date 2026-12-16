import { notFound, redirect } from "next/navigation";
import { ProjectDetailClient } from "@/components/projects/ProjectDetailClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const { id } = await params;

  const project = await prisma.project.findFirst({
    where: { id, workspaceId: ctx.workspace.id },
    select: { id: true },
  });
  if (!project) {
    notFound();
  }

  return (
    <ProjectDetailClient
      projectId={project.id}
      user={ctx.user}
      workspace={ctx.workspace}
    />
  );
}
