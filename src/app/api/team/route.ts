import { getStore } from "@/lib/storage";
import { badJson, isUniqueViolation, readJson } from "@/lib/http";
import { isValidEmail, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ROLES = ["Admin", "Member", "Viewer"] as const;

export async function POST(request: Request) {
  const body = await readJson(request);
  if (body === null) return badJson();
  try {
    const email = stringField(body.email).toLowerCase();
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    const role = ROLES.includes(body.role as (typeof ROLES)[number]) ? (body.role as (typeof ROLES)[number]) : "Member";
    const member = await (await getStore()).inviteTeamMember(email, role);
    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "This person is already on the team." }, { status: 409 });
    console.error("Failed to invite team member", error);
    return NextResponse.json({ error: "Unable to invite team member." }, { status: 500 });
  }
}
