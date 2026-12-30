import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";
import { verifyUnsubscribeToken } from "@/lib/mail/unsub-token";

export const dynamic = "force-dynamic";

// RFC 8058 one-click posts an empty body; browsers may open the link with GET.
async function handle(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t");
  if (!token) return NextResponse.json({ error: "missing token" }, { status: 400 });
  const secret = process.env.UNSUB_SECRET;
  if (!secret) return NextResponse.json({ error: "not configured" }, { status: 500 });
  const verified = await verifyUnsubscribeToken(token, secret);
  if (!verified) return NextResponse.json({ error: "invalid token" }, { status: 400 });
  const store = await getStore();
  const contact = await store.getContact(verified.contactId);
  if (!contact) return NextResponse.json({ ok: true });
  await store.updateContact(contact.id, { status: "unsubscribed" });
  await store.suppress({ email: contact.email.toLowerCase(), reason: "unsubscribe", source: "one_click", detail: `campaign ${verified.campaignId}` });
  return NextResponse.json({ ok: true });
}

export async function POST(request: NextRequest) {
  return handle(request);
}

export async function GET(request: NextRequest) {
  return handle(request);
}
