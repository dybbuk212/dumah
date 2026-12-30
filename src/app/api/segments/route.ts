import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import type { SegmentRule } from "@/lib/types";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (body === null) return badJson();
    const name = String(body.name ?? "").trim();
    if (!name) return NextResponse.json({ error: "Segment name is required." }, { status: 400 });
    const type = body.type === "manual" ? "manual" : "rules";
    const rules: SegmentRule[] = Array.isArray(body.rules)
      ? body.rules
          .filter((rule: unknown): rule is SegmentRule =>
            typeof rule === "object" && rule !== null &&
            ["segment", "status", "emailDomain"].includes(String((rule as SegmentRule).field)) &&
            ["is", "is_not", "contains"].includes(String((rule as SegmentRule).operator)),
          )
          .slice(0, 6)
      : [];
    const segment = await (await getStore()).createSegment({
      name,
      description: String(body.description ?? "").trim(),
      type,
      rules,
    });
    return NextResponse.json(segment, { status: 201 });
  } catch (error) {
    console.error("Failed to create segment", error);
    return NextResponse.json({ error: "Unable to create segment." }, { status: 500 });
  }
}
