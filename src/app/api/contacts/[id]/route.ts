import { getStore } from "@/lib/storage";
import { parseId, readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const MAX = { firstName: 100, lastName: 100, segment: 50 };

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const contactId = parseId(id);
  if (!contactId) return NextResponse.json({ error: "Invalid contact id." }, { status: 400 });

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const input: Record<string, string> = {};
  if (["subscribed", "unsubscribed", "pending"].includes(String(parsed.body.status))) {
    input.status = String(parsed.body.status);
  }
  for (const key of ["firstName", "lastName", "segment"] as const) {
    const value = stringField(parsed.body[key]);
    if (value === "") continue;
    if (value.length > MAX[key]) {
      return NextResponse.json({ error: `${key} must be at most ${MAX[key]} characters.` }, { status: 400 });
    }
    input[key] = value;
  }

  try {
    const contact = await (await getStore()).updateContact(contactId, input);
    if (!contact) return NextResponse.json({ error: "Contact not found." }, { status: 404 });
    return NextResponse.json(contact);
  } catch (error) {
    console.error("Failed to update contact", error);
    return NextResponse.json({ error: "Unable to update contact." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const contactId = parseId(id);
  if (!contactId) return NextResponse.json({ error: "Invalid contact id." }, { status: 400 });

  try {
    const contact = await (await getStore()).deleteContact(contactId);
    if (!contact) return NextResponse.json({ error: "Contact not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete contact", error);
    return NextResponse.json({ error: "Unable to delete contact." }, { status: 500 });
  }
}
