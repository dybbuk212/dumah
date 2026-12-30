import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Postmark webhooks are authenticated with a shared secret in the URL query
 * (?t=...), which is the only mechanism Postmark offers.
 */
export async function POST(request: NextRequest) {
  let secret: string | undefined;
  try {
    const { env } = getCloudflareContext();
    secret = (env as { POSTMARK_WEBHOOK_SECRET?: string }).POSTMARK_WEBHOOK_SECRET;
  } catch {
    secret = process.env.POSTMARK_WEBHOOK_SECRET;
  }

  const provided = request.nextUrl.searchParams.get("t");
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    RecordType?: string;
    Type?: string;
    Email?: string;
    Description?: string;
  } | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const email = String(body.Email ?? "").toLowerCase();
  if (!email) return NextResponse.json({ ok: true });

  const store = await getStore();
  if (body.RecordType === "Bounce" && body.Type === "HardBounce") {
    await store.suppress({
      email,
      reason: "hard_bounce",
      source: "postmark",
      detail: String(body.Description ?? "").slice(0, 500),
    });
  } else if (body.RecordType === "SpamComplaint") {
    await store.suppress({ email, reason: "complaint", source: "postmark", detail: "Postmark SpamComplaint" });
  }

  return NextResponse.json({ ok: true });
}
