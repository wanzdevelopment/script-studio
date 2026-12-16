import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/settings/SettingsClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";

export default async function SettingsPage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  return (
    <SettingsClient
      initialUser={ctx.user}
      initialWorkspace={ctx.workspace}
    />
  );
}
