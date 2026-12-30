import { getStore } from "@/lib/storage";
import type { TeamMember } from "@/lib/types";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    if (!["Admin", "Member", "Viewer"].includes(body.role)) {
      return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    }
    const member = await (await getStore()).updateTeamMemberRole(Number(id), body.role as TeamMember["role"]);
    if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 });
    return NextResponse.json(member);
  } catch (error) {
    console.error("Failed to update team member", error);
    return NextResponse.json({ error: "Unable to update role." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const ok = await (await getStore()).removeTeamMember(Number(id));
    if (!ok) return NextResponse.json({ error: "Cannot remove this member." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to remove team member", error);
    return NextResponse.json({ error: "Unable to remove member." }, { status: 500 });
  }
}
