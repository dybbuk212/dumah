import { getStore } from "@/lib/storage";
import type { SegmentRule } from "@/lib/types";
import { readJsonBody, stringField } from "@/lib/validate";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX = { name: 100, description: 300, value: 100 };
const FIELDS = ["segment", "status", "emailDomain"] as const;
const OPERATORS = ["is", "is_not", "contains"] as const;

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const name = stringField(parsed.body.name);
  const description = stringField(parsed.body.description);
  const type = parsed.body.type === "manual" ? "manual" : "rules";

  if (name.length === 0 || name.length > MAX.name) {
    return NextResponse.json({ error: `Segment name must be 1-${MAX.name} characters.` }, { status: 400 });
  }
  if (description.length > MAX.description) {
    return NextResponse.json({ error: `Description must be at most ${MAX.description} characters.` }, { status: 400 });
  }

  const rules: SegmentRule[] = Array.isArray(parsed.body.rules)
    ? parsed.body.rules
        .filter((rule): rule is SegmentRule => {
          if (typeof rule !== "object" || rule === null) return false;
          const candidate = rule as Partial<SegmentRule>;
          return (
            (FIELDS as readonly string[]).includes(String(candidate.field)) &&
            (OPERATORS as readonly string[]).includes(String(candidate.operator)) &&
            typeof candidate.value === "string"
          );
        })
        .slice(0, 6)
        .map((rule) => ({ ...rule, value: rule.value.slice(0, MAX.value) }))
    : [];

  try {
    const segment = await (await getStore()).createSegment({ name, description, type, rules });
    return NextResponse.json(segment, { status: 201 });
  } catch (error) {
    console.error("Failed to create segment", error);
    return NextResponse.json({ error: "Unable to create segment." }, { status: 500 });
  }
}
