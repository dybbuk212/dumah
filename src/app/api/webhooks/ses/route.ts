import { NextResponse, type NextRequest } from "next/server";
import { applyBounce } from "@/lib/hygiene/bounces";
import { getStore } from "@/lib/storage";
import { parseSnsSubscribeUrl, verifySnsEnvelope, type SnsEnvelope } from "@/lib/auth/sns-verify";

export const dynamic = "force-dynamic";

/**
 * Amazon SES bounce/complaint events arrive over SNS. The envelope is verified
 * against the AWS certificate before anything inside it is trusted.
 */
export async function POST(request: NextRequest) {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > 256 * 1024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }
  const raw = await request.text();
  if (raw.length > 256 * 1024) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  let body: SnsEnvelope;
  try {
    body = JSON.parse(raw) as SnsEnvelope;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!(await verifySnsEnvelope(body))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  if (body.Type === "SubscriptionConfirmation") {
    const subscribeUrl = parseSnsSubscribeUrl(body.SubscribeURL ?? "", body);
    if (!subscribeUrl) return NextResponse.json({ error: "Invalid subscription URL" }, { status: 400 });
    try {
      const confirmation = await fetch(subscribeUrl, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      });
      if (!confirmation.ok) return NextResponse.json({ error: "SNS confirmation failed" }, { status: 502 });
    } catch {
      return NextResponse.json({ error: "SNS confirmation failed" }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  }
  if (body.Type !== "Notification") return NextResponse.json({ ok: true });

  const message = JSON.parse(body.Message) as {
    eventType: "Bounce" | "Complaint" | "Delivery" | "Send";
    mail?: { messageId?: string };
    bounce?: {
      bounceType?: "Permanent" | "Transient" | "Undetermined";
      bounceSubType?: string;
      bouncedRecipients?: Array<{ emailAddress: string; status?: string; diagnosticCode?: string }>;
    };
    complaint?: {
      complainedRecipients?: Array<{ emailAddress: string }>;
      complaintFeedbackType?: string;
    };
  };

  const recipient = message.bounce?.bouncedRecipients?.[0];
  const email = recipient?.emailAddress ?? message.complaint?.complainedRecipients?.[0]?.emailAddress;
  if (!email) return NextResponse.json({ ok: true });

  const store = await getStore();
  if (message.eventType === "Bounce") {
    const kind = message.bounce?.bounceType;
    await applyBounce(store, {
      provider: "ses",
      messageId: message.mail?.messageId,
      email,
      eventType: "bounce",
      bounceType: kind === "Permanent" ? "permanent" : kind === "Transient" ? "transient" : "undetermined",
      bounceSubtype: message.bounce?.bounceSubType,
      smtpCode: recipient?.status,
      smtpResponse: recipient?.diagnosticCode,
      raw: raw,
    });
  } else if (message.eventType === "Complaint") {
    await applyBounce(store, {
      provider: "ses",
      messageId: message.mail?.messageId,
      email,
      eventType: "complaint",
      smtpResponse: message.complaint?.complaintFeedbackType ?? "FBL",
      raw: raw,
    });
  }

  return NextResponse.json({ ok: true });
}
