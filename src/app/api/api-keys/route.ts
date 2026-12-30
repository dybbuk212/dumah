import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (body === null) return badJson();
    const name = String(body.name ?? "").trim();
    if (!name) return NextResponse.json({ error: "Key name is required." }, { status: 400 });
    const { key, apiKey } = await (await getStore()).createApiKey(name);
    return NextResponse.json({ key, apiKey }, { status: 201 });
  } catch (error) {
    console.error("Failed to create API key", error);
    return NextResponse.json({ error: "Unable to create API key." }, { status: 500 });
  }
}
