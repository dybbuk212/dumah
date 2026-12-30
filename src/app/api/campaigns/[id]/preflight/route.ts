import { NextResponse, type NextRequest } from "next/server";
import { resolveAudience } from "@/lib/segments/resolve";
import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";
import { checkAddressesWithSharmota, isSuppressible, type SharmotaCheckResult } from "@/lib/hygiene/sharmota";

export const dynamic = "force-dynamic";

/**
 * Reports how many recipients a campaign would reach, and how many of them
 * are already suppressed or look undeliverable. Nothing is sent or stored.
 */
export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const campaignId = parseId(id);
  if (!campaignId) return NextResponse.json({ error: "Invalid campaign id." }, { status: 400 });

  const store = await getStore();
  const data = await store.getDashboardData();
  const campaign = data.campaigns.find((candidate) => candidate.id === campaignId);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

  const resolved = resolveAudience(data, campaign.audience);
  if (!resolved.ok) return NextResponse.json({ error: resolved.error }, { status: 400 });
  const audience = resolved.contacts;
  const statusSkipped = data.contacts.filter((contact) => contact.status !== "subscribed").length;

  const audienceEmails = audience.map((contact) => contact.email.toLowerCase());
  const suppressedEmails = new Set(await store.filterSuppressed(audienceEmails));
  const live = audience.filter((contact) => !suppressedEmails.has(contact.email.toLowerCase()));
  const alreadySuppressed = audience.length - live.length;

  const uniqueEmails = Array.from(new Set(live.map((contact) => contact.email.toLowerCase())));
  let flagged: SharmotaCheckResult[] = [];
  let cacheHits = 0;
  let cacheMisses = 0;
  if (uniqueEmails.length > 0 && process.env.SHARMOTA_API_URL) {
    const batch = await checkAddressesWithSharmota(uniqueEmails, {
      url: process.env.SHARMOTA_API_URL,
      token: process.env.SHARMOTA_TOKEN,
      mode: process.env.SHARMOTA_MODE,
    });
    flagged = batch.results.filter(isSuppressible);
    cacheHits = batch.cacheHits;
    cacheMisses = batch.cacheMisses;
  }

  const sharmotaSuppressed = flagged.length;
  return NextResponse.json({
    campaignId,
    totalAudience: audience.length,
    alreadySuppressed,
    statusSkipped,
    checkedBySharmota: uniqueEmails.length,
    sharmotaSuppressed,
    clean: live.length - sharmotaSuppressed,
    flagged,
    cacheHits,
    cacheMisses,
  });
}
