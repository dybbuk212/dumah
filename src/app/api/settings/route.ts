import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const body = await readJson(request);
    if (body === null) return badJson();
    const input: Record<string, string> = {};
    for (const key of ["workspaceName", "fromName", "fromEmail", "replyTo", "timezone", "domain"] as const) {
      if (typeof body[key] === "string" && body[key].trim()) input[key] = body[key].trim();
    }
    const settings = await (await getStore()).updateSettings(input);
    if (!settings) return NextResponse.json({ error: "Workspace settings not found." }, { status: 404 });
    return NextResponse.json(settings);
  } catch (error) {
    console.error("Failed to update settings", error);
    return NextResponse.json({ error: "Unable to save settings." }, { status: 500 });
  }
}
