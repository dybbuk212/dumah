import { getStore } from "@/lib/storage";
import { isValidEmail, parseId, readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const MAX = { name: 200, subject: 300, audience: 100, content: 100_000 };

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const campaignId = parseId(id);
  if (!campaignId) return NextResponse.json({ error: "Invalid campaign id." }, { status: 400 });

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const input: Record<string, string | number | null> = {};
  for (const key of ["name", "subject", "audience"] as const) {
    const value = stringField(parsed.body[key]);
    if (value === "") continue;
    if (value.length > MAX[key]) {
      return NextResponse.json({ error: `${key} must be at most ${MAX[key]} characters.` }, { status: 400 });
    }
    input[key] = value;
  }
  if (typeof parsed.body.content === "string") {
    if (parsed.body.content.length > MAX.content) {
      return NextResponse.json({ error: "The email body is too long." }, { status: 400 });
    }
    input.content = parsed.body.content;
  }
  for (const key of ["description", "fromName", "replyTo"] as const) {
    // Present-but-empty clears the override, so these are not skipped like the fields above.
    if (typeof parsed.body[key] !== "string") continue;
    const value = parsed.body[key].trim();
    if (value.length > (key === "description" ? 500 : 100) || (key === "replyTo" && value !== "" && !isValidEmail(value.toLowerCase()))) {
      return NextResponse.json({ error: `${key} is not valid.` }, { status: 400 });
    }
    input[key] = key === "replyTo" ? value.toLowerCase() : value;
  }
  if (["project", "always", "never"].includes(String(parsed.body.tracking))) input.tracking = String(parsed.body.tracking);
  for (const key of ["recipients", "delivered", "opens", "clicks"] as const) {
    const value = parsed.body[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) continue;
    input[key] = Math.floor(value);
  }

  try {
    const campaign = await (await getStore()).updateCampaign(campaignId, input);
    if (!campaign) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    return NextResponse.json(campaign);
  } catch (error) {
    console.error("Failed to update campaign", error);
    return NextResponse.json({ error: "Unable to update campaign." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const campaignId = parseId(id);
  if (!campaignId) return NextResponse.json({ error: "Invalid campaign id." }, { status: 400 });

  try {
    const campaign = await (await getStore()).deleteCampaign(campaignId);
    if (!campaign) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete campaign", error);
    return NextResponse.json({ error: "Unable to delete campaign." }, { status: 500 });
  }
}
