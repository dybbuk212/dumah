import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

// Verification needs a live provider, so there is deliberately no PATCH here.
export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const domainId = parseId(id);
  if (!domainId) return NextResponse.json({ error: "Invalid domain id." }, { status: 400 });

  try {
    const removed = await (await getStore()).deleteDomain(domainId);
    if (!removed) return NextResponse.json({ error: "Domain not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete domain", error);
    return NextResponse.json({ error: "Unable to delete domain." }, { status: 500 });
  }
}
