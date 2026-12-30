import { getStore } from "@/lib/storage";
import { isValidEmail } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    const role = ["Admin", "Member", "Viewer"].includes(body.role) ? body.role : "Member";
    const member = await (await getStore()).inviteTeamMember(email, role);
    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    console.error("Failed to invite team member", error);
    return NextResponse.json({ error: "Unable to invite team member." }, { status: 500 });
  }
}
