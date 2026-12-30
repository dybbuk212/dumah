import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const campaignId = parseId(id);
  if (!campaignId) return NextResponse.json({ error: "Invalid campaign id." }, { status: 400 });

  const store = await getStore();
  const job = await store.getLatestSendJobForCampaign(campaignId);
  if (!job) return NextResponse.json({ error: "No active send job" }, { status: 404 });
  if (job.status !== "sending" && job.status !== "queued") {
    return NextResponse.json({ error: "Job not cancellable" }, { status: 409 });
  }

  await store.updateSendJob(job.id, { status: "cancelled", completedAt: new Date().toISOString() });
  // Otherwise the campaign would show "active" forever.
  await store.updateCampaign(campaignId, { status: "draft" });
  return NextResponse.json({ ok: true });
}
