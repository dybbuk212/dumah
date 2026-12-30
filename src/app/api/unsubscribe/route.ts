import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";
import { verifyUnsubscribeToken } from "@/lib/mail/unsub-token";

export const dynamic = "force-dynamic";

/**
 * One-click unsubscribe (RFC 8058). The token in the List-Unsubscribe header
 * is the only credential, so this route is public but cannot be guessed.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const token = request.nextUrl.searchParams.get("t");
  if (!token) return NextResponse.json({ error: "missing token" }, { status: 400 });

  let secret: string | undefined;
  try {
    const { env } = getCloudflareContext();
    secret = (env as { UNSUB_SECRET?: string }).UNSUB_SECRET;
  } catch {
    secret = process.env.UNSUB_SECRET;
  }
  if (!secret) return NextResponse.json({ error: "not configured" }, { status: 500 });

  const verified = await verifyUnsubscribeToken(token, secret);
  if (!verified) return NextResponse.json({ error: "invalid token" }, { status: 400 });

  const store = await getStore();
  const contact = await store.getContact(verified.contactId);
  if (!contact) return NextResponse.json({ ok: true });

  await store.updateContact(contact.id, { status: "unsubscribed" });
  await store.suppress({
    email: contact.email.toLowerCase(),
    reason: "unsubscribe",
    source: "one_click",
    detail: `campaign ${verified.campaignId}`,
  });

  return NextResponse.json({ ok: true });
}
