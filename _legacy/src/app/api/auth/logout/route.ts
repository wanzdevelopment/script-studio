import { apiOk } from "@/lib/api/responses";
import { clearSessionCookie } from "@/lib/auth/session";

export async function POST(request: Request) {
  const response = apiOk({ ok: true });
  return clearSessionCookie(response, request);
}
