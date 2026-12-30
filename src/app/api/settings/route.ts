import { getStore } from "@/lib/storage";
import { isValidDomain, isValidEmail, readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX = { workspaceName: 100, fromName: 100, timezone: 64, customerLanguage: 50 };

export async function PATCH(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const input: Record<string, string> = {};

  for (const key of ["workspaceName", "fromName", "timezone", "customerLanguage"] as const) {
    const value = stringField(parsed.body[key]);
    if (value === "") continue;
    if (value.length > MAX[key]) {
      return NextResponse.json({ error: `${key} must be at most ${MAX[key]} characters.` }, { status: 400 });
    }
    input[key] = value;
  }

  for (const key of ["fromEmail", "replyTo"] as const) {
    const value = stringField(parsed.body[key]).toLowerCase();
    if (value === "") continue;
    if (!isValidEmail(value)) {
      return NextResponse.json({ error: `${key} is not a valid email address.` }, { status: 400 });
    }
    input[key] = value;
  }

  const domain = stringField(parsed.body.domain).toLowerCase();
  if (domain !== "") {
    if (!isValidDomain(domain)) {
      return NextResponse.json({ error: "Domain is not a valid hostname." }, { status: 400 });
    }
    input.domain = domain;
  }

  const tracking = String(parsed.body.emailTracking ?? "");
  if (["enabled", "disabled"].includes(tracking)) input.emailTracking = tracking;

  if (Object.keys(input).length === 0) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  try {
    const settings = await (await getStore()).updateSettings(input);
    if (!settings) return NextResponse.json({ error: "Workspace settings not found." }, { status: 404 });
    return NextResponse.json(settings);
  } catch (error) {
    console.error("Failed to update settings", error);
    return NextResponse.json({ error: "Unable to save settings." }, { status: 500 });
  }
}
