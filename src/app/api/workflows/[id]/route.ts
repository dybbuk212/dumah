import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const body = await readJson(request);
  if (body === null) return badJson();
  try {
    const { id } = await params;
    const input: Record<string, string> = {};
    for (const key of ["name", "description", "trigger"] as const) {
      if (typeof body[key] === "string" && body[key].trim()) input[key] = body[key].trim();
    }
    if (["active", "paused", "draft"].includes(body.status as string)) input.status = body.status as string;
    const workflow = await (await getStore()).updateWorkflow(Number(id), input);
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
