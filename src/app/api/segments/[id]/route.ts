import { getStore } from "@/lib/storage";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const segment = await (await getStore()).deleteSegment(Number(id));
    if (!segment) return NextResponse.json({ error: "Segment not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete segment", error);
    return NextResponse.json({ error: "Unable to delete segment." }, { status: 500 });
  }
}
