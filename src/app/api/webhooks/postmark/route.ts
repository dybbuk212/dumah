import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.POSTMARK_WEBHOOK_SECRET;
  const provided = request.nextUrl.searchParams.get("t");
  if (!secret || provided !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const email = String(body.Email ?? "").toLowerCase();
  if (!email) return NextResponse.json({ ok: true });
  const store = await getStore();
  if (body.RecordType === "Bounce" && body.Type === "HardBounce") {
    await store.suppress({ email, reason: "hard_bounce", source: "postmark", detail: String(body.Description ?? "").slice(0, 500) });
  } else if (body.RecordType === "SpamComplaint") {
    await store.suppress({ email, reason: "complaint", source: "postmark", detail: "Postmark SpamComplaint" });
  }
  return NextResponse.json({ ok: true });
}
