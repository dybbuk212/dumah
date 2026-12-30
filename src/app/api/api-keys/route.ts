import { getStore } from "@/lib/storage";
import { readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const name = stringField(parsed.body.name);
  if (name.length === 0 || name.length > 80) {
    return NextResponse.json({ error: "Key name must be 1-80 characters." }, { status: 400 });
  }

  try {
    const result = await (await getStore()).createApiKey(name);
    // The plain key is returned exactly once, here. Storage keeps only a hash.
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Failed to create API key", error);
    return NextResponse.json({ error: "Unable to create API key." }, { status: 500 });
  }
}
