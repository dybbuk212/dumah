import { NextResponse, type NextRequest } from "next/server";
import { authConfig, constantTimeEqual, SESSION_COOKIE, verifySessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = authConfig();
  if (!auth.enabled) return NextResponse.json({ authenticated: true, via: "open" });
  if (!auth.configured) return NextResponse.json({ authenticated: false }, { status: 401 });
  const header = request.headers.get("authorization");
  if (header) {
    const [scheme, ...rest] = header.split(" ");
    if (scheme?.toLowerCase() === "bearer" && (await constantTimeEqual(rest.join(" ").trim(), auth.password))) {
      return NextResponse.json({ authenticated: true, via: "bearer" });
    }
  }
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && (await verifySessionCookie(cookie, auth.secret))) {
    return NextResponse.json({ authenticated: true, via: "cookie" });
  }
  return NextResponse.json({ authenticated: false }, { status: 401 });
}
