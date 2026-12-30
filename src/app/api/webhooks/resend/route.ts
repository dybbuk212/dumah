import { NextResponse, type NextRequest } from "next/server";
import { Webhook } from "svix";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

type ResendEvent = {
  type?: string;
  data?: { to?: string[]; bounce?: { type?: string; message?: string } };
};

export async function POST(request: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "not configured" }, { status: 500 });
  const payload = await request.text();
  let event: ResendEvent;
  try {
    event = new Webhook(secret).verify(payload, {
      "svix-id": request.headers.get("svix-id") ?? "",
      "svix-timestamp": request.headers.get("svix-timestamp") ?? "",
      "svix-signature": request.headers.get("svix-signature") ?? "",
    }) as unknown as ResendEvent;
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }
  const email = event?.data?.to?.[0]?.toLowerCase();
  if (!email) return NextResponse.json({ ok: true });
  const store = await getStore();
  if (event.type === "email.bounced" && event.data?.bounce?.type === "permanent") {
    await store.suppress({ email, reason: "hard_bounce", source: "resend", detail: String(event.data.bounce.message ?? "").slice(0, 500) });
  } else if (event.type === "email.complained") {
    await store.suppress({ email, reason: "complaint", source: "resend", detail: "Resend complaint" });
  }
  return NextResponse.json({ ok: true });
}
