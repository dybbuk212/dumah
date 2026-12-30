import { NextResponse, type NextRequest } from "next/server";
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

  const email =
    message.bounce?.bouncedRecipients?.[0]?.emailAddress ?? message.complaint?.complainedRecipients?.[0]?.emailAddress;
  if (!email) return NextResponse.json({ ok: true });

  const store = await getStore();
  const lower = email.toLowerCase();

  if (message.eventType === "Bounce" && message.bounce?.bounceType === "Permanent") {
    const recipient = message.bounce.bouncedRecipients?.[0];
    await store.suppress({
      email: lower,
      reason: "hard_bounce",
      source: "ses",
      detail: `${recipient?.status ?? ""} ${recipient?.diagnosticCode ?? ""}`.trim().slice(0, 500),
    });
  } else if (message.eventType === "Complaint") {
    await store.suppress({
      email: lower,
      reason: "complaint",
      source: "ses",
      detail: message.complaint?.complaintFeedbackType ?? "FBL",
    });
  }

  return NextResponse.json({ ok: true });
}
