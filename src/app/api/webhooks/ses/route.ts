import { NextResponse, type NextRequest } from "next/server";
import { applyBounce } from "@/lib/hygiene/bounces";
import { getStore } from "@/lib/storage";
import { verifySnsEnvelope, type SnsEnvelope } from "@/lib/auth/sns-verify";

export const dynamic = "force-dynamic";

// SNS endpoints live on exact hosts like sns.us-east-1.amazonaws.com.
const SNS_HOST_RE = /^sns\.[a-z0-9-]+\.amazonaws\.com$/i;

/**
 * Returns the URL only if it is an HTTPS URL on an exact AWS host with no
 * userinfo segment. Parsing via `new URL()` and checking `hostname` prevents
 * SSRF bypasses such as `https://sns.us-east-1.amazonaws.com@evil.example/`,
 * where a naive prefix regex would match but the request actually goes to an
 * attacker-controlled host.
 */
function parseAwsHttpsUrl(raw: string, hostRe: RegExp): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!hostRe.test(url.hostname)) return null;
  // Defense in depth: reject any embedded credentials.
  if (url.username || url.password) return null;
  return url;
}

/**
 * Rebuilds a validated URL as a literal https:// string from its protocol,
 * hostname, pathname and search only. Dropping userinfo and port means the
 * value handed to `fetch` is fully sanitized regardless of what the incoming
 * payload contained, which is what the SSRF sanitizer needs to see at the call
 * site itself. (SubscribeURL carries its confirmation token in the query, so
 * `search` must be preserved.)
 */
function awsHttpsFetchTarget(url: URL): string {
  return `${url.protocol}//${url.hostname}${url.pathname}${url.search}`;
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
    // parsed URL (protocol + exact hostname, no userinfo) before fetching to
    // avoid SSRF via a crafted SubscribeURL, and refuse redirects so the
    // validated URL cannot be swapped for an attacker-controlled target.
    const subscribeUrl = parseAwsHttpsUrl(body.SubscribeURL, SNS_HOST_RE);
    if (!subscribeUrl) {
      return NextResponse.json({ error: "Invalid SubscribeURL" }, { status: 400 });
    }
    await fetch(awsHttpsFetchTarget(subscribeUrl), { method: "GET", redirect: "error" });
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
