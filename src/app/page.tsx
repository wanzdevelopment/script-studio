import { redirect } from "next/navigation";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";

export default async function HomePage() {
  const ctx = await getCurrentUserWithWorkspace();
  if (ctx) {
    redirect("/dashboard");
  }
  redirect("/login");
}
