import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";

export default async function DashboardPage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) {
    redirect("/login");
  }

  return <DashboardClient user={ctx.user} workspace={ctx.workspace} />;
}
