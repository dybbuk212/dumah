import { getStore } from "@/lib/storage";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const ok = await (await getStore()).revokeApiKey(Number(id));
    if (!ok) return NextResponse.json({ error: "API key not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to revoke API key", error);
    return NextResponse.json({ error: "Unable to revoke API key." }, { status: 500 });
  }
}
