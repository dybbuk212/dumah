import { NextResponse, type NextRequest } from "next/server";
import {
  MAX_PASSWORD_LENGTH,
  SESSION_COOKIE,
  adminPassword,
  constantTimeEqual,
  credentialsValid,
  mintSessionCookie,
  sessionSecret,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const FAIL_DELAY_MS = 400;

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!credentialsValid()) {
    return NextResponse.json(
      { error: "Server is not configured: set DUMAH_API_KEY (12+ characters) and DUMAH_SESSION_SECRET (32+ characters)." },
      { status: 503 },
    );
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const password = typeof body.password === "string" ? body.password : "";

  // Reject over-long input outright instead of truncating it, so a prefix can never match.
  if (password.length > MAX_PASSWORD_LENGTH || !(await constantTimeEqual(password, adminPassword()))) {
    await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS));
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  const { cookie, maxAge } = await mintSessionCookie(sessionSecret(), "admin");
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, cookie, {
    httpOnly: true,
    // NODE_ENV is not reliable on Workers, so trust the request itself as well.
    secure:
      request.nextUrl.protocol === "https:" ||
      request.headers.get("x-forwarded-proto") === "https" ||
      process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return response;
}
