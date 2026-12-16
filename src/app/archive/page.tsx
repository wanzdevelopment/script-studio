import { redirect } from "next/navigation";
import { ArchiveClient } from "@/components/archive/ArchiveClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";

export default async function ArchivePage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  return <ArchiveClient user={ctx.user} workspace={ctx.workspace} />;
}
