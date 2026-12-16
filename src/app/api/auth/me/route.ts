import { apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";

export async function GET() {
  try {
    const { user, workspace } = await requireAuth();
    return apiOk({ user, workspace });
  } catch (err) {
    return handleApiError(err);
  }
}
