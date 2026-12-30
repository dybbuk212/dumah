import { NextResponse } from "next/server";

/**
 * Parse a JSON request body. Returns null for malformed JSON or a
 * non-object payload, so routes can answer 400 instead of 500.
 */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function badJson() {
  return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
}

/**
 * Canonical unique-violation check: Postgres reports code 23505,
 * D1 reports "UNIQUE constraint failed". Matching on the code avoids
 * false positives from message text.
 */
export function isUniqueViolation(error: unknown): boolean {
  // Drizzle wraps driver errors, so walk the cause chain. Postgres reports
  // code 23505; D1 reports "UNIQUE constraint failed".
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    const e = current as { code?: string; message?: string; cause?: unknown };
    if (e.code === "23505") return true;
    if (
      typeof e.message === "string" &&
      (e.message.includes("UNIQUE constraint failed") || e.message.includes("duplicate key value violates unique constraint"))
    ) {
      return true;
    }
    current = e.cause;
  }
  return false;
}

export function duplicateError(message: string) {
  return Object.assign(new Error(message), { code: "23505" });
}
