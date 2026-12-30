import { getStore } from "@/lib/storage";
import { isUniqueViolation, isValidEmail, readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const ROLES = ["Admin", "Member", "Viewer"] as const;
type Role = (typeof ROLES)[number];

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const email = stringField(parsed.body.email).toLowerCase();
  const role = (ROLES as readonly string[]).includes(String(parsed.body.role)) ? (String(parsed.body.role) as Role) : "Member";

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  try {
    const member = await (await getStore()).inviteTeamMember(email, role);
    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "This person is already on the team." }, { status: 409 });
    }
    console.error("Failed to invite team member", error);
    return NextResponse.json({ error: "Unable to invite team member." }, { status: 500 });
  }
}
