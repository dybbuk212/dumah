import { getStore } from "@/lib/storage";
import type { TeamMember } from "@/lib/types";
import { parseId, readJsonBody } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const ROLES = ["Admin", "Member", "Viewer"] as const;

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const memberId = parseId(id);
  if (!memberId) return NextResponse.json({ error: "Invalid member id." }, { status: 400 });

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const role = String(parsed.body.role);
  if (!(ROLES as readonly string[]).includes(role)) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }

  try {
    const member = await (await getStore()).updateTeamMemberRole(memberId, role as TeamMember["role"]);
    if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 });
    return NextResponse.json(member);
  } catch (error) {
    console.error("Failed to update team member", error);
    return NextResponse.json({ error: "Unable to update role." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const memberId = parseId(id);
  if (!memberId) return NextResponse.json({ error: "Invalid member id." }, { status: 400 });

  try {
    const removed = await (await getStore()).removeTeamMember(memberId);
    if (!removed) return NextResponse.json({ error: "Cannot remove this member." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to remove team member", error);
    return NextResponse.json({ error: "Unable to remove member." }, { status: 500 });
  }
}
