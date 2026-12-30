import { getStore } from "@/lib/storage";
import { badJson, isUniqueViolation, readJson } from "@/lib/http";
import { isValidEmail, SEGMENT_OPTIONS, stringField, validName } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (body === null) return badJson();
  try {
    const email = stringField(body.email).toLowerCase();
    const firstName = stringField(body.firstName);
    const lastName = stringField(body.lastName);
    const segment = stringField(body.segment, "Newsletter");
    if (!isValidEmail(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    if (!validName(firstName, true)) return NextResponse.json({ error: "First name must be 1–100 characters." }, { status: 400 });
    if (!validName(lastName, false)) return NextResponse.json({ error: "Last name must be at most 100 characters." }, { status: 400 });
    if (!SEGMENT_OPTIONS.includes(segment as (typeof SEGMENT_OPTIONS)[number])) {
      return NextResponse.json({ error: `Segment must be one of: ${SEGMENT_OPTIONS.join(", ")}.` }, { status: 400 });
    }
    const contact = await (await getStore()).createContact({ email, firstName, lastName, segment });
    return NextResponse.json(contact, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "A contact with this email already exists." }, { status: 409 });
    console.error("Failed to create contact", error);
    return NextResponse.json({ error: "Unable to add contact." }, { status: 500 });
  }
}
