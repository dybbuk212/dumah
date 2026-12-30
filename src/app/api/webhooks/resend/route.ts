import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse, type NextRequest } from "next/server";
import { Webhook } from "svix";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Resend signs webhooks with Svix. The raw body must be verified before any
 * JSON parsing, so the payload is read as text first.
 */
export async function POST(request: NextRequest) {
  let svixSecret: string | undefined;
  try {
    const { env } = getCloudflareContext();
    svixSecret = (env as { RESEND_WEBHOOK_SECRET?: string }).RESEND_WEBHOOK_SECRET;
  } catch {
    svixSecret = process.env.RESEND_WEBHOOK_SECRET;
  }
  if (!svixSecret) return NextResponse.json({ error: "not configured" }, { status: 500 });

  const payload = await request.text();
  const headers = Object.fromEntries(request.headers);

  let event: { type?: string; data?: Record<string, unknown> };
  try {
    const webhook = new Webhook(svixSecret);
    event = webhook.verify(payload, {
      "svix-id": headers["svix-id"] ?? "",
      "svix-timestamp": headers["svix-timestamp"] ?? "",
      "svix-signature": headers["svix-signature"] ?? "",
    }) as unknown as { type?: string; data?: Record<string, unknown> };
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const store = await getStore();
  const to = event.data?.to;
  const email = Array.isArray(to) && typeof to[0] === "string" ? to[0].toLowerCase() : "";
  if (!email) return NextResponse.json({ ok: true });

  if (event.type === "email.bounced") {
    const bounce = event.data?.bounce as { type?: string; message?: string } | undefined;
    if (bounce?.type === "permanent") {
      await store.suppress({
        email,
        reason: "hard_bounce",
        source: "resend",
        detail: String(bounce.message ?? "").slice(0, 500),
      });
    }
  } else if (event.type === "email.complained") {
    await store.suppress({ email, reason: "complaint", source: "resend", detail: "Resend complaint" });
  }

  return NextResponse.json({ ok: true });
}
