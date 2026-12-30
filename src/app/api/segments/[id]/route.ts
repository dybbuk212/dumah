import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const segmentId = parseId(id);
  if (!segmentId) return NextResponse.json({ error: "Invalid segment id." }, { status: 400 });

  try {
    const segment = await (await getStore()).deleteSegment(segmentId);
    if (!segment) return NextResponse.json({ error: "Segment not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete segment", error);
    return NextResponse.json({ error: "Unable to delete segment." }, { status: 500 });
  }
}
