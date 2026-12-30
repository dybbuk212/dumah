import { readEnv } from "@/lib/env";
import { verifyTrackToken } from "@/lib/mail/tracking";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await context.params;
  const secret = readEnv("UNSUB_SECRET");
  const payload = secret ? await verifyTrackToken(token, secret) : null;

  // The destination comes from the signed token, never from the query string, so this cannot be
  // used to redirect people to a site the email did not link to.
  if (payload?.kind !== "click" || !payload.url) return new Response("This link is not valid.", { status: 400 });

  try {
    await (await getStore()).recordEmailEvent({
      eventType: "click",
      campaignId: payload.campaignId,
      contactId: payload.contactId,
      url: payload.url,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
  } catch (error) {
    console.error("Failed to record click", error);
  }
  return new Response(null, { status: 302, headers: { Location: payload.url, "Cache-Control": "no-store" } });
}
