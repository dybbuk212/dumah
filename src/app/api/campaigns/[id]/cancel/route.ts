import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/storage";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  const store = await getStore();
  const job = await store.getLatestSendJobForCampaign(Number(id));
  if (!job) return NextResponse.json({ error: "No active send job" }, { status: 404 });
  if (job.status !== "sending" && job.status !== "queued") return NextResponse.json({ error: "Job not cancellable" }, { status: 409 });
  await store.updateSendJob(job.id, { status: "cancelled", completedAt: new Date().toISOString() });
  return NextResponse.json({ ok: true });
}
