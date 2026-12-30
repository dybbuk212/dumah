import { getStore } from "@/lib/storage";
import { isValidEmail } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const firstName = String(body.firstName ?? "").trim();
    if (!isValidEmail(email)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    if (!firstName) return NextResponse.json({ error: "First name is required." }, { status: 400 });
    const contact = await (await getStore()).createContact({ email, firstName, lastName: String(body.lastName ?? "").trim(), segment: String(body.segment ?? "Newsletter") });
    return NextResponse.json(contact, { status: 201 });
  } catch (error) {
    const message = String(error);
    if (message.includes("UNIQUE") || message.includes("duplicate key")) return NextResponse.json({ error: "A contact with this email already exists." }, { status: 409 });
    console.error("Failed to create contact", error);
    return NextResponse.json({ error: "Unable to add contact." }, { status: 500 });
  }
}
