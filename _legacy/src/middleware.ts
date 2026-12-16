import { NextRequest, NextResponse } from "next/server";
import { BRAND_CONFIG } from "@/config/brand";
import { verifySessionToken } from "@/lib/auth/token";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/projects",
  "/ideas",
  "/documents",
  "/search",
  "/archive",
  "/settings",
];

const AUTH_PAGES = ["/login", "/register"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(BRAND_CONFIG.sessionCookieName)?.value;
  const session = token ? await verifySessionToken(token) : null;

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isProtected && !session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isAuthPage = AUTH_PAGES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isAuthPage && session) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/projects/:path*",
    "/ideas/:path*",
    "/documents/:path*",
    "/search/:path*",
    "/archive/:path*",
    "/settings/:path*",
    "/login",
    "/register",
  ],
};
