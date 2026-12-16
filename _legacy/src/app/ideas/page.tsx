import { redirect } from "next/navigation";
import { IdeaBankClient } from "@/components/story/IdeaBankClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";

export default async function IdeasPage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  return <IdeaBankClient user={ctx.user} workspace={ctx.workspace} />;
}
