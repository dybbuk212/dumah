import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const campaignId = parseId(id);
  if (!campaignId) return NextResponse.json({ error: "Invalid campaign id." }, { status: 400 });

  const store = await getStore();
  const job = await store.getLatestSendJobForCampaign(campaignId);
  if (!job) return NextResponse.json({ progress: null });

  const done = job.sent + job.failed + job.suppressed + job.skipped;
  return NextResponse.json({
    progress: {
    jobId: job.id,
    status: job.status,
    total: job.total,
    enqueued: job.enqueued,
    sent: job.sent,
    failed: job.failed,
    suppressed: job.suppressed,
    skipped: job.skipped,
    percentComplete: job.total > 0 ? Math.round((done / job.total) * 100) : 100,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    },
  });
}
