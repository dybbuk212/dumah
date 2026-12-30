import type { MessageBatch } from "@cloudflare/workers-types";
import type { SendQueueMessage } from "@/lib/types";
import { getStore } from "@/lib/storage";
import { createBatchCache, processOne, type QueueEnv } from "./process-message";

type JobDelta = { sent: number; failed: number; suppressed: number; skipped: number };

export async function handleSendQueue(batch: MessageBatch<SendQueueMessage>, env: QueueEnv): Promise<void> {
  const deltas = new Map<number, JobDelta>();
  const cache = createBatchCache();

  for (const message of batch.messages) {
    try {
      const result = await processOne(message.body, env, cache);
      // "duplicate" means another worker already owns this recipient, so it
      // must not be counted against the job total.
      if (result.outcome !== "duplicate") {
        const delta = deltas.get(result.jobId) ?? { sent: 0, failed: 0, suppressed: 0, skipped: 0 };
        delta[result.outcome] += 1;
        deltas.set(result.jobId, delta);
      }
      message.ack();
    } catch (error) {
      console.error(`[queue] msg=${message.id} err=${String(error).slice(0, 200)}`);
      message.retry();
    }
  }

  for (const [jobId, delta] of deltas) {
    try {
      await flushCounters(env, jobId, delta);
    } catch (error) {
      console.error(`[queue] counter flush job=${jobId}`, error);
    }
  }
}

async function flushCounters(env: QueueEnv, jobId: number, delta: JobDelta): Promise<void> {
  const store = await getStore(env);
  const job = await store.getSendJob(jobId);
  if (!job) return;

  const next = {
    sent: job.sent + delta.sent,
    failed: job.failed + delta.failed,
    suppressed: job.suppressed + delta.suppressed,
    skipped: job.skipped + delta.skipped,
  };
  const done = next.sent + next.failed + next.suppressed + next.skipped;
  const status = done >= job.total ? (next.failed > 0 ? "partial" : "sent") : "sending";

  await store.updateSendJob(jobId, {
    ...next,
    status,
    ...(status !== "sending" ? { completedAt: new Date().toISOString() } : {}),
  });

  if (status === "sent" || status === "partial") {
    await store.updateCampaign(job.campaignId, { status: "sent" });
  }
}
