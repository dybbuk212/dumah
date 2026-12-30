import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (body === null) return badJson();
    const name = String(body.name ?? "").trim();
    const subject = String(body.subject ?? "").trim();
    if (!name || !subject) return NextResponse.json({ error: "Campaign name and subject are required." }, { status: 400 });
    const store = await getStore();
    const campaign = await store.createCampaign({ name, subject, audience: String(body.audience ?? "All subscribers"), content: String(body.content ?? ""), status: "draft" });
    return NextResponse.json(campaign, { status: 201 });
  } catch (error) {
    console.error("Failed to create campaign", error);
    return NextResponse.json({ error: "Unable to create campaign." }, { status: 500 });
  }
}
