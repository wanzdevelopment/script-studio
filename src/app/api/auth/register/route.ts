import { z } from "zod";
import { BRAND_CONFIG } from "@/config/brand";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { hashPassword } from "@/lib/auth/password";
import { attachSessionCookie } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { UI_LOCALES } from "@/lib/domain/enums";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const RegisterSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(120),
  workspaceName: z.string().trim().max(120).optional(),
  uiLanguage: z.enum(UI_LOCALES).default("vi"),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`register:${ip}`, 15, 5 * 60 * 1000);
    if (!rate.allowed) {
      return apiError("Too many registration attempts", 429, {
        retryAfterSec: rate.retryAfterSec,
      });
    }

    const body = await request.json();
    const input = RegisterSchema.parse(body);

    const existing = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      return apiError("Email already registered", 409);
    }

    const passwordHash = await hashPassword(input.password);
    const defaultWorkspaceName =
      input.workspaceName?.trim() ||
      (input.uiLanguage === "en"
        ? `${input.displayName}'s Studio`
        : `Không gian của ${input.displayName}`);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          displayName: input.displayName,
          uiLanguage: input.uiLanguage,
          defaultWritingLanguage: input.uiLanguage,
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          uiLanguage: true,
          defaultWritingLanguage: true,
          defaultScriptFormat: true,
          defaultPaperSize: true,
          defaultFont: true,
          theme: true,
          autosaveIntervalSec: true,
          createdAt: true,
        },
      });

      const workspace = await tx.workspace.create({
        data: {
          userId: user.id,
          name: defaultWorkspaceName,
          description: "",
        },
      });

      return { user, workspace };
    });

    const response = apiOk(
      { user: created.user, workspace: created.workspace },
      201
    );
    await attachSessionCookie(
      response,
      {
        sub: created.user.id,
        email: created.user.email,
        wid: created.workspace.id,
      },
      request
    );
    response.cookies.set(BRAND_CONFIG.localeCookieName, created.user.uiLanguage, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
