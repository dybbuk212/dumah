import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const body = await readJson(request);
    if (body === null) return badJson();
    const input: Record<string, unknown> = {};
    for (const key of ["name", "subject", "audience", "content"] as const) if (typeof body[key] === "string") input[key] = body[key].trim();
    const campaign = await (await getStore()).updateCampaign(Number(id), input);
    if (!campaign) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    return NextResponse.json(campaign);
  } catch (error) {
    console.error("Failed to update campaign", error);
    return NextResponse.json({ error: "Unable to update campaign." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const campaign = await (await getStore()).deleteCampaign(Number(id));
    if (!campaign) return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete campaign", error);
    return NextResponse.json({ error: "Unable to delete campaign." }, { status: 500 });
  }
}
