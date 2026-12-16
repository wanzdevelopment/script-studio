import { redirect } from "next/navigation";
import { ProjectsListClient } from "@/components/projects/ProjectsListClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";

export default async function ProjectsPage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  return <ProjectsListClient user={ctx.user} workspace={ctx.workspace} />;
}
