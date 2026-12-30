import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, adminPassword, authRequired, constantTimeEqual, sessionSecret, verifySessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (!authRequired()) return NextResponse.json({ authenticated: true, via: "open" });

  const authorization = request.headers.get("authorization");
  if (authorization) {
    const [scheme, ...rest] = authorization.split(" ");
    if (scheme.toLowerCase() === "bearer") {
      const provided = rest.join(" ").trim();
      const expected = adminPassword();
      if (expected && (await constantTimeEqual(provided, expected))) {
        return NextResponse.json({ authenticated: true, via: "bearer" });
      }
    }
  }

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  const secret = sessionSecret();
  if (cookie && secret && (await verifySessionCookie(cookie, secret))) {
    return NextResponse.json({ authenticated: true, via: "cookie" });
  }
  return NextResponse.json({ authenticated: false }, { status: 401 });
}
