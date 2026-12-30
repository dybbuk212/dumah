import { NextResponse, type NextRequest } from "next/server";
import { MIN_PASSWORD_LENGTH, MIN_SECRET_LENGTH, SESSION_COOKIE, adminPassword, authRequired, constantTimeEqual, sessionSecret, verifySessionCookie } from "@/lib/auth/session";

// middleware.ts (not proxy.ts) on purpose: the Cloudflare adapter fully
// supports it, while proxy.ts support is still experimental.
const PUBLIC_API = new Set(["/api/health", "/api/auth/login", "/api/auth/logout", "/api/auth/me", "/api/unsubscribe"]);
const WEBHOOK_PREFIX = "/api/webhooks/";
// Opened from inside recipients' mail clients, so these cannot require a session.
const TRACK_PREFIX = "/api/track/";
const LOGIN_PATH = "/login";

export const config = {
  // Exact file names only: matching on extension would let /api/anything.svg skip the check.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico$|icon\\.svg$|dumah-mark\\.svg$|dumah-mark-light\\.svg$).*)"],
};

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const pathname = request.nextUrl.pathname;
  if (!authRequired()) {
    // No sign-in needed, so nobody should land on the password form.
    return pathname === LOGIN_PATH ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }
  if (pathname === LOGIN_PATH) return NextResponse.next();
  if (PUBLIC_API.has(pathname)) return NextResponse.next();
  if (pathname.startsWith(WEBHOOK_PREFIX) || pathname.startsWith(TRACK_PREFIX)) return NextResponse.next();

  if (await isAuthorized(request)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Unauthorized", code: "AUTH_REQUIRED" },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="dumah"' } },
    );
  }

  const loginUrl = new URL(LOGIN_PATH, request.url);
  if (pathname !== "/") loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

async function isAuthorized(request: NextRequest): Promise<boolean> {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const [scheme, ...rest] = authorization.split(" ");
    if (scheme.toLowerCase() === "bearer") {
      const provided = rest.join(" ").trim();
      // DUMAH_API_KEY is the current name; DUMAH_ADMIN_PASSWORD still works.
      const expected = adminPassword();
      if (expected.length >= MIN_PASSWORD_LENGTH && (await constantTimeEqual(provided, expected))) return true;
    }
  }

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  const secret = sessionSecret();
  return Boolean(cookie && secret.length >= MIN_SECRET_LENGTH && (await verifySessionCookie(cookie, secret)));
}
