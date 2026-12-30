import { NextResponse, type NextRequest } from "next/server";
import { applyBounce } from "@/lib/hygiene/bounces";
import { getStore } from "@/lib/storage";
import { verifySnsEnvelope, type SnsEnvelope } from "@/lib/auth/sns-verify";

export const dynamic = "force-dynamic";

/**
 * Amazon SES bounce/complaint events arrive over SNS. The envelope is verified
 * against the AWS certificate before anything inside it is trusted.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  let body: SnsEnvelope;
  try {
    body = JSON.parse(raw) as SnsEnvelope;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!(await verifySnsEnvelope(body))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  if (body.Type === "SubscriptionConfirmation" && body.SubscribeURL) {
    await fetch(body.SubscribeURL, { method: "GET" });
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
