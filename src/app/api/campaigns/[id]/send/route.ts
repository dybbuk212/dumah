import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getStore } from "@/lib/storage";
import type { Contact, DashboardData, SendQueueMessage } from "@/lib/types";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const ENQUEUE_CHUNK = 100;

type QueueBinding = { sendBatch(messages: Array<{ body: SendQueueMessage; contentType: "json" }>): Promise<void> };

function resolveAudience(data: DashboardData, audience: string): Contact[] {
  let list = data.contacts.filter((contact) => contact.status === "subscribed");
  const segment = data.segments.find((entry) => entry.name === audience);
  if (segment) list = list.filter((contact) => contact.segment === segment.name);
  return list;
}

function queueBinding(): QueueBinding | null {
  try {
    const { env } = getCloudflareContext();
    return ((env as unknown as { SEND_QUEUE?: QueueBinding }).SEND_QUEUE ?? null);
  } catch {
    return null;
  }
}

export async function POST(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  const campaignId = Number(id);
  const store = await getStore();
  const data = await store.getDashboardData();
  const campaign = data.campaigns.find((item) => item.id === campaignId);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  if (campaign.status === "sent") return NextResponse.json({ error: "Already sent" }, { status: 409 });
  if (campaign.status === "active") return NextResponse.json({ error: "Sending in progress" }, { status: 409 });

  const audience = resolveAudience(data, campaign.audience);
  if (audience.length === 0) return NextResponse.json({ error: "No recipients" }, { status: 400 });
  const audienceEmails = audience.map((contact) => contact.email.toLowerCase());
  const suppressedSet = new Set(await store.filterSuppressed(audienceEmails));
  const live = audience.filter((contact) => !suppressedSet.has(contact.email.toLowerCase()));
  if (live.length === 0) return NextResponse.json({ error: "All suppressed" }, { status: 400 });

  const queue = queueBinding();
  if (!queue) return NextResponse.json({ error: "SEND_QUEUE binding not configured" }, { status: 503 });

  const job = await store.createSendJob({ campaignId, workspaceId: data.settings.id, total: live.length });
  const messages = live.map((contact) => ({
    body: {
      v: 1 as const,
      campaignId,
      contactId: contact.id,
      jobId: job.id,
      workspaceId: data.settings.id,
      enqueuedAt: Date.now(),
      idempotencyKey: `c${campaignId}-u${contact.id}-j${job.id}`,
    },
    contentType: "json" as const,
  }));
  let enqueued = 0;
  for (let i = 0; i < messages.length; i += ENQUEUE_CHUNK) {
    await queue.sendBatch(messages.slice(i, i + ENQUEUE_CHUNK));
    enqueued += Math.min(ENQUEUE_CHUNK, messages.length - i);
  }
  await store.updateSendJob(job.id, { status: "sending", enqueued, startedAt: new Date().toISOString() });
  await store.updateCampaign(campaignId, { status: "active" });
  return NextResponse.json({ jobId: job.id, enqueued, total: live.length, suppressedAtEnqueue: audience.length - live.length });
}
