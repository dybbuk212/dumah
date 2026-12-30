import { getStore } from "@/lib/storage";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    if (body.action === "verify") {
      const domain = await (await getStore()).verifyDomain(Number(id));
      if (!domain) return NextResponse.json({ error: "Domain not found." }, { status: 404 });
      return NextResponse.json(domain);
    }
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (error) {
    console.error("Failed to update domain", error);
    return NextResponse.json({ error: "Unable to verify domain." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const ok = await (await getStore()).deleteDomain(Number(id));
    if (!ok) return NextResponse.json({ error: "Domain not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete domain", error);
    return NextResponse.json({ error: "Unable to delete domain." }, { status: 500 });
  }
}
