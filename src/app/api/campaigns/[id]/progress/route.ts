import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  const store = await getStore();
  const job = await store.getLatestSendJobForCampaign(Number(id));
  if (!job) return NextResponse.json({ progress: null });
  const done = job.sent + job.failed + job.suppressed + job.skipped;
  const percent = job.total > 0 ? Math.round((done / job.total) * 100) : 100;
  return NextResponse.json({
    jobId: job.id,
    status: job.status,
    total: job.total,
    enqueued: job.enqueued,
    sent: job.sent,
    failed: job.failed,
    suppressed: job.suppressed,
    skipped: job.skipped,
    percentComplete: percent,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
  });
}
