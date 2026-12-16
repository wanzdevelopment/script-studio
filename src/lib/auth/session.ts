import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { BRAND_CONFIG } from "@/config/brand";
import { prisma } from "@/lib/db";
import {
  createSessionToken,
  SESSION_MAX_AGE_SECONDS,
  type SessionPayload,
  verifySessionToken,
} from "./token";

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(BRAND_CONFIG.sessionCookieName)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getCurrentUserWithWorkspace() {
  const session = await getSession();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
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
      editorPrefsJson: true,
      shortcutsJson: true,
      exportPrefsJson: true,
      createdAt: true,
      updatedAt: true,
      workspaces: {
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  });

  if (!user || user.workspaces.length === 0) {
    return null;
  }

  return {
    user,
    workspace: user.workspaces[0],
  };
}

export class UnauthorizedError extends Error {
  constructor() {
    super("UNAUTHORIZED");
    this.name = "UnauthorizedError";
  }
}

export async function requireAuth() {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) {
    throw new UnauthorizedError();
  }
  return ctx;
}

export function resolveSecureCookieFlag(request?: Request): boolean {
  const override = process.env.COOKIE_SECURE;
  if (override === "true") return true;
  if (override === "false") return false;
  if (request) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto) {
      return forwardedProto === "https";
    }
    try {
      return new URL(request.url).protocol === "https:";
    } catch {
      return false;
    }
  }
  return false;
}

export async function attachSessionCookie(
  res: NextResponse,
  payload: SessionPayload,
  request?: Request
): Promise<NextResponse> {
  const token = await createSessionToken(payload);
  res.cookies.set(BRAND_CONFIG.sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: resolveSecureCookieFlag(request),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return res;
}

export function clearSessionCookie(
  res: NextResponse,
  request?: Request
): NextResponse {
  res.cookies.set(BRAND_CONFIG.sessionCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: resolveSecureCookieFlag(request),
    path: "/",
    maxAge: 0,
  });
  return res;
}
