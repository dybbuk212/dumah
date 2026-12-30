import { getStore } from "@/lib/storage";
import { isUniqueViolation, isValidEmail, readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX = { firstName: 100, lastName: 100, segment: 50 };

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const email = stringField(parsed.body.email).toLowerCase();
  const firstName = stringField(parsed.body.firstName);
  const lastName = stringField(parsed.body.lastName);
  const segment = stringField(parsed.body.segment, "Newsletter");

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }
  if (firstName.length === 0 || firstName.length > MAX.firstName) {
    return NextResponse.json({ error: `First name must be 1-${MAX.firstName} characters.` }, { status: 400 });
  }
  if (lastName.length > MAX.lastName) {
    return NextResponse.json({ error: `Last name must be at most ${MAX.lastName} characters.` }, { status: 400 });
  }
  if (segment.length === 0 || segment.length > MAX.segment) {
    return NextResponse.json({ error: `Segment must be 1-${MAX.segment} characters.` }, { status: 400 });
  }

  try {
    const contact = await (await getStore()).createContact({ email, firstName, lastName, segment });
    return NextResponse.json(contact, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "A contact with this email already exists." }, { status: 409 });
    }
    console.error("Failed to create contact", error);
    return NextResponse.json({ error: "Unable to add contact." }, { status: 500 });
  }
}
