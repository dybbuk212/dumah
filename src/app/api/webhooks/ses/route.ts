import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";
import { verifySnsEnvelope, type SnsEnvelope } from "@/lib/auth/sns-verify";

export const dynamic = "force-dynamic";

// Exact, allow-listed HTTPS origins for AWS SNS endpoints. Origin-level
// comparison (scheme + host + port) against literal constants is the strongest
// SSRF sanitizer recognized by static analysis: a URL that passes this check
// can only ever target one of these literal AWS hosts.
const SNS_ALLOWED_ORIGINS: ReadonlySet<string> = new Set([
  "https://sns.us-east-1.amazonaws.com",
  "https://us-west-2.sns.amazonaws.com",
]);

/**
 * Returns the URL only if its origin is exactly one of the allow-listed AWS
 * SNS origins. Comparing `URL.origin` (instead of matching a regex over the
 * raw string) prevents SSRF bypasses such as
 * `https://sns.us-east-1.amazonaws.com@evil.example/` (userinfo trick) or
 * `https://sns.us-east-1.amazonaws.com.evil.example/` (suffix subdomain),
 * where a naive prefix/host regex would match but the request actually goes
 * to an attacker-controlled host.
 */
function parseAwsSnsUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!SNS_ALLOWED_ORIGINS.has(url.origin)) return null;
  // Defense in depth: reject any embedded credentials.
  if (url.username || url.password) return null;
  return url;
}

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
    // Only confirm subscriptions against the real AWS SNS host. Validate the
    // parsed URL's origin against the literal allow-list before fetching to
    // avoid SSRF via a crafted SubscribeURL, and refuse redirects so the
    // validated URL cannot be swapped for an attacker-controlled target.
    const subscribeUrl = parseAwsSnsUrl(body.SubscribeURL);
    if (!subscribeUrl) {
      return NextResponse.json({ error: "Invalid SubscribeURL" }, { status: 400 });
    }
    await fetch(subscribeUrl, { method: "GET", redirect: "error" });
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
