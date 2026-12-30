import { getStore } from "@/lib/storage";
import { parseId, readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const MAX = { name: 150, description: 1000, trigger: 150 };
const STATUSES = ["active", "paused", "draft"] as const;

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const workflowId = parseId(id);
  if (!workflowId) return NextResponse.json({ error: "Invalid workflow id." }, { status: 400 });

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const input: Record<string, string> = {};
  const status = String(parsed.body.status);
  if ((STATUSES as readonly string[]).includes(status)) input.status = status;

  for (const key of ["name", "description", "trigger"] as const) {
    const value = stringField(parsed.body[key]);
    if (value === "") continue;
    if (value.length > MAX[key]) {
      return NextResponse.json({ error: `${key} must be at most ${MAX[key]} characters.` }, { status: 400 });
    }
    input[key] = value;
  }

  if (Object.keys(input).length === 0) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  try {
    const workflow = await (await getStore()).updateWorkflow(workflowId, input);
    if (!workflow) return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
    return NextResponse.json(workflow);
  } catch (error) {
    console.error("Failed to update workflow", error);
    return NextResponse.json({ error: "Unable to update workflow." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const workflowId = parseId(id);
  if (!workflowId) return NextResponse.json({ error: "Invalid workflow id." }, { status: 400 });

  try {
    const workflow = await (await getStore()).deleteWorkflow(workflowId);
    if (!workflow) return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete workflow", error);
    return NextResponse.json({ error: "Unable to delete workflow." }, { status: 500 });
  }
}
