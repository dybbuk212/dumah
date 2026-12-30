import { getStore } from "@/lib/storage";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    const input: Record<string, unknown> = {};
    if (["subscribed", "unsubscribed", "pending"].includes(body.status)) input.status = body.status;
    for (const key of ["firstName", "lastName", "segment"] as const) if (typeof body[key] === "string") input[key] = body[key].trim();
    const contact = await (await getStore()).updateContact(Number(id), input);
    if (!contact) return NextResponse.json({ error: "Contact not found." }, { status: 404 });
    return NextResponse.json(contact);
  } catch (error) {
    console.error("Failed to update contact", error);
    return NextResponse.json({ error: "Unable to update contact." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const contact = await (await getStore()).deleteContact(Number(id));
    if (!contact) return NextResponse.json({ error: "Contact not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete contact", error);
    return NextResponse.json({ error: "Unable to delete contact." }, { status: 500 });
  }
}
