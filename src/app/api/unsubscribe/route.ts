import { NextResponse, type NextRequest } from "next/server";
import { readEnv } from "@/lib/env";
import { verifyUnsubscribeToken } from "@/lib/mail/unsub-token";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 20px;color:#222"><h1 style="font-size:20px">${title}</h1>${body}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } },
  );

/**
 * What a person sees when they click the unsubscribe link. Nothing changes until they press
 * the button, because mail scanners often open links automatically.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const token = request.nextUrl.searchParams.get("t");
  const secret = readEnv("UNSUB_SECRET");
  if (!token || !secret || !(await verifyUnsubscribeToken(token, secret))) {
    return page("This link isn't valid", "<p>It may have expired. Reply to the email and we'll remove you by hand.</p>", 400);
  }
  return page(
    "Unsubscribe",
    `<p>Press the button to stop receiving these emails.</p><button id="go" style="padding:10px 18px;font-size:15px;cursor:pointer">Unsubscribe</button><p id="msg" role="status"></p><script>document.getElementById("go").onclick=async function(){var r=await fetch(location.href,{method:"POST"});document.getElementById("msg").textContent=r.ok?"You have been unsubscribed.":"Something went wrong. Please try again.";if(r.ok)this.remove();};</script>`,
  );
}

/** One-click unsubscribe (RFC 8058). The token in the List-Unsubscribe header is the only credential. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const token = request.nextUrl.searchParams.get("t");
  if (!token) return NextResponse.json({ error: "missing token" }, { status: 400 });

  const secret = readEnv("UNSUB_SECRET");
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
