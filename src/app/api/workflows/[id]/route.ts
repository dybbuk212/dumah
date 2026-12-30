import { getStore } from "@/lib/storage";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await request.json();
    if (!["active", "paused", "draft"].includes(body.status)) return NextResponse.json({ error: "Invalid workflow status." }, { status: 400 });
    const workflow = await (await getStore()).updateWorkflow(Number(id), body.status);
    if (!workflow) return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
    return NextResponse.json(workflow);
  } catch (error) {
    console.error("Failed to update workflow", error);
    return NextResponse.json({ error: "Unable to update workflow." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const workflow = await (await getStore()).deleteWorkflow(Number(id));
    if (!workflow) return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete workflow", error);
    return NextResponse.json({ error: "Unable to delete workflow." }, { status: 500 });
  }
}
