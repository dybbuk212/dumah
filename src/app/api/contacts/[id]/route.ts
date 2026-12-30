import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { SEGMENT_OPTIONS, stringField, validName } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const body = await readJson(request);
  if (body === null) return badJson();
  try {
    const { id } = await params;
    const input: Record<string, string> = {};
    if (["subscribed", "unsubscribed", "pending"].includes(body.status as string)) input.status = body.status as string;
    const firstName = stringField(body.firstName, "");
    const lastName = stringField(body.lastName, "");
    if (body.firstName !== undefined && !validName(firstName, true)) {
      return NextResponse.json({ error: "First name must be 1–100 characters." }, { status: 400 });
    }
    if (body.lastName !== undefined && !validName(lastName, false)) {
      return NextResponse.json({ error: "Last name must be at most 100 characters." }, { status: 400 });
    }
    if (body.firstName !== undefined) input.firstName = firstName;
    if (body.lastName !== undefined) input.lastName = lastName;
    const segment = stringField(body.segment, "");
    if (body.segment !== undefined) {
      if (!SEGMENT_OPTIONS.includes(segment as (typeof SEGMENT_OPTIONS)[number])) {
        return NextResponse.json({ error: `Segment must be one of: ${SEGMENT_OPTIONS.join(", ")}.` }, { status: 400 });
      }
      input.segment = segment;
    }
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
