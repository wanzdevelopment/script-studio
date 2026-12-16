import { z } from "zod";
import { BRAND_CONFIG } from "@/config/brand";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { verifyPassword } from "@/lib/auth/password";
import { attachSessionCookie } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const LoginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`login:${ip}`, 15, 5 * 60 * 1000);
    if (!rate.allowed) {
      return apiError("Too many login attempts", 429, {
        retryAfterSec: rate.retryAfterSec,
      });
    }

    const body = await request.json();
    const input = LoginSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { email: input.email },
      include: {
        workspaces: {
          orderBy: { createdAt: "asc" },
          take: 1,
        },
      },
    });

    if (!user) {
      return apiError("Invalid credentials", 401);
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      return apiError("Invalid credentials", 401);
    }

    let workspace = user.workspaces[0];
    if (!workspace) {
      workspace = await prisma.workspace.create({
        data: {
          userId: user.id,
          name: `${user.displayName}'s Studio`,
        },
      });
    }

    const sanitizedUser = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      uiLanguage: user.uiLanguage,
      defaultWritingLanguage: user.defaultWritingLanguage,
      defaultScriptFormat: user.defaultScriptFormat,
      defaultPaperSize: user.defaultPaperSize,
      defaultFont: user.defaultFont,
      theme: user.theme,
      autosaveIntervalSec: user.autosaveIntervalSec,
    };

    const response = apiOk({ user: sanitizedUser, workspace });
    await attachSessionCookie(
      response,
      {
        sub: user.id,
        email: user.email,
        wid: workspace.id,
      },
      request
    );
    response.cookies.set(BRAND_CONFIG.localeCookieName, user.uiLanguage, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });
    response.cookies.set(BRAND_CONFIG.themeCookieName, user.theme, {
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
