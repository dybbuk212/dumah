import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, adminPassword, constantTimeEqual, mintSessionCookie, sessionSecret } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const FAIL_DELAY_MS = 400;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const expected = adminPassword();
  const secret = sessionSecret();
  if (!expected || !secret) {
    return NextResponse.json({ error: "Set DUMAH_API_KEY and DUMAH_SESSION_SECRET on the server first." }, { status: 503 });
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const password = typeof body.password === "string" ? body.password : "";

  if (!(await constantTimeEqual(password, expected))) {
    await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS));
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  const { cookie, maxAge } = await mintSessionCookie(secret, "admin");
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, cookie, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return response;
}
