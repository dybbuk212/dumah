import { NextResponse, type NextRequest } from "next/server";
import { authConfig, constantTimeEqual, SESSION_COOKIE, verifySessionCookie } from "@/lib/auth/session";

// middleware.ts (not proxy.ts) on purpose: the Cloudflare adapter fully supports it.
const PUBLIC_PATHS = new Set([
  "/login",
  "/api/health",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/me",
  "/api/unsubscribe",
]);
const WEBHOOK_PREFIX = "/api/webhooks/";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const auth = authConfig();
  if (!auth.enabled || PUBLIC_PATHS.has(pathname) || pathname.startsWith(WEBHOOK_PREFIX)) return NextResponse.next();

  if (await isAuthorized(request, auth)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized", code: "AUTH_REQUIRED" }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="dumah"' } });
  }
  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

async function isAuthorized(request: NextRequest, auth: ReturnType<typeof authConfig>): Promise<boolean> {
  if (!auth.configured) return false;
  const header = request.headers.get("authorization");
  if (header) {
    const [scheme, ...rest] = header.split(" ");
    if (scheme?.toLowerCase() === "bearer" && (await constantTimeEqual(rest.join(" ").trim(), auth.password))) return true;
  }
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && (await verifySessionCookie(cookie, auth.secret))) return true;
  return false;
}

export const config = {
  matcher: ["/((?!_next/|icon.svg|dumah-mark.svg|dumah-mark-light.svg).*)"],
};
