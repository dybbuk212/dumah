import { getStore } from "@/lib/storage";
import { isValidEmail, readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX = { name: 200, subject: 300, audience: 100, content: 100_000, description: 500, fromName: 100 };
const TRACKING = ["project", "always", "never"] as const;

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const name = stringField(parsed.body.name);
  const subject = stringField(parsed.body.subject);
  const audience = stringField(parsed.body.audience, "All subscribers");
  const content = stringField(parsed.body.content);
  const description = stringField(parsed.body.description);
  const fromName = stringField(parsed.body.fromName);
  const replyTo = stringField(parsed.body.replyTo).toLowerCase();
  const tracking = (TRACKING as readonly string[]).includes(String(parsed.body.tracking)) ? (String(parsed.body.tracking) as (typeof TRACKING)[number]) : "project";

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

  if (description.length > MAX.description || fromName.length > MAX.fromName) {
    return NextResponse.json({ error: "Description or sender name is too long." }, { status: 400 });
  }
  if (replyTo !== "" && !isValidEmail(replyTo)) {
    return NextResponse.json({ error: "Reply-to is not a valid email address." }, { status: 400 });
  }

  try {
    // Nothing is sent yet, so every campaign starts as a draft.
    const campaign = await (await getStore()).createCampaign({ name, subject, audience, content, description, fromName: fromName || null, replyTo: replyTo || null, tracking, status: "draft" });
    return NextResponse.json(campaign, { status: 201 });
  } catch (error) {
    console.error("Failed to create campaign", error);
    return NextResponse.json({ error: "Unable to create campaign." }, { status: 500 });
  }
}
