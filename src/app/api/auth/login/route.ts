import { NextResponse, type NextRequest } from "next/server";
import { authConfig, constantTimeEqual, SESSION_COOKIE } from "@/lib/auth/session";
import { mintSessionCookie } from "@/lib/auth/session";
import { badJson, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
const FAIL_DELAY_MS = 400;

export async function POST(request: NextRequest) {
  const body = await readJson(request);
  if (body === null) return badJson();
  const auth = authConfig();
  if (!auth.configured) {
    return NextResponse.json(
      { error: "Set DUMAH_API_KEY (12+ characters) and DUMAH_SESSION_SECRET (32+ characters) on the server." },
      { status: 503 },
    );
  }
  const password = String(body.password ?? "").slice(0, 256);
  if (!(await constantTimeEqual(password, auth.password))) {
    await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }
  const { cookie, maxAge } = await mintSessionCookie(auth.secret, "admin");
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, cookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    path: "/",
    maxAge,
  });
  return response;
}
