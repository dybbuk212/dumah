import { getStore } from "@/lib/storage";
import { readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX = { name: 200, subject: 300, audience: 100, content: 100_000 };

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const name = stringField(parsed.body.name);
  const subject = stringField(parsed.body.subject);
  const audience = stringField(parsed.body.audience, "All subscribers");
  const content = stringField(parsed.body.content);

  if (name.length === 0 || name.length > MAX.name) {
    return NextResponse.json({ error: `Campaign name must be 1-${MAX.name} characters.` }, { status: 400 });
  }
  if (subject.length === 0 || subject.length > MAX.subject) {
    return NextResponse.json({ error: `Subject line must be 1-${MAX.subject} characters.` }, { status: 400 });
  }
  if (audience.length > MAX.audience) {
    return NextResponse.json({ error: `Audience must be at most ${MAX.audience} characters.` }, { status: 400 });
  }
  if (content.length > MAX.content) {
    return NextResponse.json({ error: "The email body is too long." }, { status: 400 });
  }

  try {
    // Nothing is sent yet, so every campaign starts as a draft.
    const campaign = await (await getStore()).createCampaign({ name, subject, audience, content, status: "draft" });
    return NextResponse.json(campaign, { status: 201 });
  } catch (error) {
    console.error("Failed to create campaign", error);
    return NextResponse.json({ error: "Unable to create campaign." }, { status: 500 });
  }
}
