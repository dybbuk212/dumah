import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";
import { checkAddressesWithSharmota, isSuppressible, type SharmotaCheckResult } from "@/lib/hygiene/sharmota";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  const campaignId = Number(id);
  const store = await getStore();
  const data = await store.getDashboardData();
  const campaign = data.campaigns.find((item) => item.id === campaignId);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

  const subscriberBase = data.contacts.filter((contact) => contact.status === "subscribed");
  const segment = data.segments.find((entry) => entry.name === campaign.audience);
  const audience = segment ? subscriberBase.filter((contact) => contact.segment === segment.name) : subscriberBase;
  const statusSkipped = data.contacts.length - audience.length;

  const audienceEmails = audience.map((contact) => contact.email.toLowerCase());
  const suppressedEmails = new Set(await store.filterSuppressed(audienceEmails));
  const live = audience.filter((contact) => !suppressedEmails.has(contact.email.toLowerCase()));
  const alreadySuppressed = audience.length - live.length;
  const uniqueEmails = Array.from(new Set(live.map((contact) => contact.email.toLowerCase())));

  let flagged: SharmotaCheckResult[] = [];
  let cacheHits = 0;
  let cacheMisses = 0;
  if (uniqueEmails.length > 0 && process.env.SHARMOTA_API_URL) {
    const batch = await checkAddressesWithSharmota(uniqueEmails);
    flagged = batch.results.filter(isSuppressible);
    cacheHits = batch.cacheHits;
    cacheMisses = batch.cacheMisses;
  }

  return NextResponse.json({
    campaignId,
    totalAudience: audience.length,
    alreadySuppressed,
    statusSkipped,
    checkedBySharmota: uniqueEmails.length,
    sharmotaSuppressed: flagged.length,
    clean: live.length - flagged.length,
    flagged,
    cacheHits,
    cacheMisses,
  });
}
