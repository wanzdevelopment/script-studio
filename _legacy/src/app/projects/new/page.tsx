import { redirect } from "next/navigation";
import { NewProjectClient } from "@/components/projects/NewProjectClient";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";

export default async function NewProjectPage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  return (
    <NewProjectClient
      user={ctx.user}
      workspace={ctx.workspace}
      defaults={{
        writingLanguage: ctx.user.defaultWritingLanguage,
        scriptFormat: ctx.user.defaultScriptFormat,
      }}
    />
  );
}
