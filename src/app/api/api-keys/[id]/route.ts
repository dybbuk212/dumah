import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const keyId = parseId(id);
  if (!keyId) return NextResponse.json({ error: "Invalid API key id." }, { status: 400 });

  try {
    const revoked = await (await getStore()).revokeApiKey(keyId);
    if (!revoked) return NextResponse.json({ error: "API key not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to revoke API key", error);
    return NextResponse.json({ error: "Unable to revoke API key." }, { status: 500 });
  }
}
