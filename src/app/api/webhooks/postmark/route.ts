import { NextResponse, type NextRequest } from "next/server";
import { readEnv } from "@/lib/env";
import { applyBounce } from "@/lib/hygiene/bounces";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

const PERMANENT = new Set(["HardBounce", "BadEmailAddress"]);
const TRANSIENT = new Set(["Transient", "SoftBounce", "DnsError"]);

/**
 * Postmark webhooks are authenticated with a shared secret in the URL query
 * (?t=...), which is the only mechanism Postmark offers.
 */
export async function POST(request: NextRequest) {
  const secret = readEnv("POSTMARK_WEBHOOK_SECRET");
  if (!secret || request.nextUrl.searchParams.get("t") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const raw = await request.text();
  let body: { RecordType?: string; Type?: string; Email?: string; Description?: string; MessageID?: string; Details?: string; TypeCode?: number } | null;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const email = String(body?.Email ?? "");
  if (!body || !email) return NextResponse.json({ ok: true });

  const store = await getStore();
  if (body.RecordType === "SpamComplaint") {
    await applyBounce(store, { provider: "postmark", messageId: body.MessageID, email, eventType: "complaint", smtpResponse: "Postmark SpamComplaint", raw });
  } else if (body.RecordType === "Bounce") {
    const type = body.Type ?? "";
    await applyBounce(store, {
      provider: "postmark",
      messageId: body.MessageID,
      email,
      eventType: "bounce",
      bounceType: PERMANENT.has(type) ? "permanent" : TRANSIENT.has(type) ? "transient" : "undetermined",
      bounceSubtype: type,
      smtpCode: body.TypeCode === undefined ? undefined : String(body.TypeCode),
      smtpResponse: body.Description ?? body.Details,
      raw,
    });
  }
  return NextResponse.json({ ok: true });
}
