import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { MessageSendRequest, Queue } from "@cloudflare/workers-types";
import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";
import type { Contact, DashboardData, SendQueueMessage } from "@/lib/types";

export const dynamic = "force-dynamic";

const ENQUEUE_CHUNK = 100;

function resolveAudience(data: DashboardData, audience: string): Contact[] {
  let list = data.contacts.filter((contact) => contact.status === "subscribed");
  const segment = data.segments.find((candidate) => candidate.name === audience);
  if (segment) list = list.filter((contact) => contact.segment === segment.name);
  return list;
}

/**
 * Creates a send job and enqueues one message per recipient. The queue
 * consumer does the actual sending, so this route returns immediately.
 */
export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const campaignId = parseId(id);
  if (!campaignId) return NextResponse.json({ error: "Invalid campaign id." }, { status: 400 });

  const store = await getStore();
  const data = await store.getDashboardData();
  const campaign = data.campaigns.find((candidate) => candidate.id === campaignId);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  if (campaign.status === "sent") return NextResponse.json({ error: "Already sent" }, { status: 409 });
  if (campaign.status === "active") return NextResponse.json({ error: "Sending in progress" }, { status: 409 });

  const audience = resolveAudience(data, campaign.audience);
  if (audience.length === 0) return NextResponse.json({ error: "No recipients" }, { status: 400 });

  const suppressed = new Set(await store.filterSuppressed(audience.map((contact) => contact.email.toLowerCase())));
  const live = audience.filter((contact) => !suppressed.has(contact.email.toLowerCase()));
  if (live.length === 0) return NextResponse.json({ error: "All recipients are suppressed" }, { status: 400 });

  let queue: Queue<SendQueueMessage> | undefined;
  try {
    const { env } = getCloudflareContext();
    queue = (env as { SEND_QUEUE?: Queue<SendQueueMessage> }).SEND_QUEUE;
  } catch {
    queue = undefined;
  }
  if (!queue) {
    return NextResponse.json({ error: "SEND_QUEUE binding not configured. Sending runs on Cloudflare Workers." }, { status: 500 });
  }

  const job = await store.createSendJob({ campaignId, workspaceId: data.settings.id, total: live.length });

  const messages: MessageSendRequest<SendQueueMessage>[] = live.map((contact) => ({
    body: {
      v: 1,
      campaignId,
      contactId: contact.id,
      jobId: job.id,
      workspaceId: data.settings.id,
      enqueuedAt: Date.now(),
      idempotencyKey: `c${campaignId}-u${contact.id}-j${job.id}`,
    },
    contentType: "json",
  }));

  let enqueued = 0;
  for (let index = 0; index < messages.length; index += ENQUEUE_CHUNK) {
    await queue.sendBatch(messages.slice(index, index + ENQUEUE_CHUNK));
    enqueued += Math.min(ENQUEUE_CHUNK, messages.length - index);
  }

  await store.updateSendJob(job.id, { status: "sending", enqueued, startedAt: new Date().toISOString() });
  await store.updateCampaign(campaignId, { status: "active" });

  return NextResponse.json({
    jobId: job.id,
    enqueued,
    total: live.length,
    suppressedAtEnqueue: audience.length - live.length,
  });
}
