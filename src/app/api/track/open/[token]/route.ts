import { readEnv } from "@/lib/env";
import { verifyTrackToken } from "@/lib/mail/tracking";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";

// A 1x1 transparent GIF.
const PIXEL = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (char) => char.charCodeAt(0));

export async function GET(request: Request, context: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await context.params;
  const secret = readEnv("UNSUB_SECRET");
  const payload = secret ? await verifyTrackToken(token, secret) : null;

  if (payload?.kind === "open") {
    try {
      await (await getStore()).recordEmailEvent({
        eventType: "open",
        campaignId: payload.campaignId,
        contactId: payload.contactId,
        userAgent: request.headers.get("user-agent") ?? undefined,
      });
    } catch (error) {
      console.error("Failed to record open", error);
    }
  }
  // Always answer with the image, so a bad token looks the same as a good one.
  return new Response(PIXEL, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0" } });
}
