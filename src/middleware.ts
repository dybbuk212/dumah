import { NextResponse, type NextRequest } from "next/server";
import { authConfig, isValidSession, SESSION_COOKIE } from "@/lib/auth";

// middleware.ts (not proxy.ts) on purpose: the Cloudflare adapter fully supports it.
const PUBLIC_PATHS = new Set(["/login", "/api/auth/login", "/api/health"]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const auth = authConfig();
  if (!auth.enabled || PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  if (auth.configured && (await isValidSession(request.cookies.get(SESSION_COOKIE)?.value))) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // Exclude by exact name only, so no API path can slip past with a file extension.
  matcher: ["/((?!_next/|icon.svg|dumah-mark.svg|dumah-mark-light.svg).*)"],
};
