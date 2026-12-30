import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (body === null) return badJson();
    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    if (!name || !description) return NextResponse.json({ error: "Name and description are required." }, { status: 400 });
    const workflow = await (await getStore()).createWorkflow({ name, description, trigger: String(body.trigger ?? "Contact subscribed") });
    return NextResponse.json(workflow, { status: 201 });
  } catch (error) {
    console.error("Failed to create workflow", error);
    return NextResponse.json({ error: "Unable to create workflow." }, { status: 500 });
  }
}
