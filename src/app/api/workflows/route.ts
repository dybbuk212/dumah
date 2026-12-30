import { getStore } from "@/lib/storage";
import { readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX = { name: 150, description: 1000, trigger: 150 };

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const name = stringField(parsed.body.name);
  const description = stringField(parsed.body.description);
  const trigger = stringField(parsed.body.trigger, "event.user.signed_up");

  if (name.length === 0 || name.length > MAX.name) {
    return NextResponse.json({ error: `Workflow name must be 1-${MAX.name} characters.` }, { status: 400 });
  }
  if (description.length === 0 || description.length > MAX.description) {
    return NextResponse.json({ error: `Description must be 1-${MAX.description} characters.` }, { status: 400 });
  }
  if (trigger.length > MAX.trigger) {
    return NextResponse.json({ error: `Trigger must be at most ${MAX.trigger} characters.` }, { status: 400 });
  }

  try {
    const workflow = await (await getStore()).createWorkflow({ name, description, trigger, status: "draft" });
    return NextResponse.json(workflow, { status: 201 });
  } catch (error) {
    console.error("Failed to create workflow", error);
    return NextResponse.json({ error: "Unable to create workflow." }, { status: 500 });
  }
}
