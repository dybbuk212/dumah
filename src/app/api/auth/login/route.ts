import { authConfig, createSession, passwordMatches, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/auth";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const auth = authConfig();
  if (!auth.configured) {
    return NextResponse.json(
      { error: "Set DUMAH_ADMIN_PASSWORD (12+ characters) and DUMAH_SESSION_SECRET (32+ characters) on the server." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!(await passwordMatches(typeof body.password === "string" ? body.password.slice(0, 256) : ""))) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await createSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return response;
}
