import type { MessageBatch } from "@cloudflare/workers-types";
import type { SendQueueMessage } from "@/lib/types";
import { getStore } from "@/lib/storage";
import { createBatchCache, processOne, type QueueEnv } from "./process-message";

/** 1 first try + max_retries (3) in wrangler.jsonc. Keep the two in step. */
export const MAX_ATTEMPTS = 4;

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
      console.error(`[queue] msg=${message.id} attempt=${message.attempts} err=${String(error).slice(0, 200)}`);
      if (message.attempts >= MAX_ATTEMPTS) {
        // Out of retries. The reason is already in send_log, so count it as failed and stop,
        // otherwise the job would wait for this recipient forever.
        const delta = deltas.get(message.body.jobId) ?? { sent: 0, failed: 0, suppressed: 0, skipped: 0 };
        delta.failed += 1;
        deltas.set(message.body.jobId, delta);
        message.ack();
      } else {
        // 15s, 30s, 60s: gives a full mailbox or a short provider outage time to clear.
        message.retry({ delaySeconds: 15 * 2 ** (message.attempts - 1) });
      }
    }
  }

  for (const [jobId, delta] of deltas) {
    try {
      await finishIfDone(env, jobId, delta);
    } catch (error) {
      console.error(`[queue] counter flush job=${jobId}`, error);
    }
  }
}

async function finishIfDone(env: QueueEnv, jobId: number, delta: JobDelta): Promise<void> {
  const store = await getStore(env);
  // One atomic statement: five consumers can report into the same job at once.
  const job = await store.incrementSendJob(jobId, delta);
  if (!job) return;

  const done = job.sent + job.failed + job.suppressed + job.skipped;
  if (done < job.total) return;

  // A cancelled job keeps its status; in-flight messages still report in after the cancel.
  if (job.status === "cancelled") return;

  const status = job.sent === 0 ? "failed" : job.failed > 0 ? "partial" : "sent";
  await store.updateSendJob(jobId, { status, completedAt: new Date().toISOString() });
  // Nothing was delivered, so the campaign goes back to draft instead of claiming it was sent.
  await store.updateCampaign(job.campaignId, { status: status === "failed" ? "draft" : "sent" });
}
