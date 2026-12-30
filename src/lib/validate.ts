/**
 * Request-input helpers shared by every API route.
 *
 * These exist because route bodies used to be coerced with String(...), which
 * turns arrays and objects into strings and let malformed payloads through.
 * Everything here either rejects a value outright or bounds it before it can
 * reach the database or a regular expression.
 */

/** Returns trimmed strings only. Arrays, objects and numbers are rejected. */
export function stringField(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

export type ParsedBody = { ok: true; body: Record<string, unknown> } | { ok: false };

/**
 * Reads a JSON object body. Malformed JSON, arrays and primitives all return
 * `{ ok: false }` so a route can answer 400 instead of leaking a 500.
 */
export async function readJsonBody(request: Request): Promise<ParsedBody> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return { ok: false };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false };
  }
  return { ok: true, body: parsed as Record<string, unknown> };
}

/** Parses an `/[id]` path segment. Returns null for anything that is not a positive integer. */
export function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return id > 0 && id <= Number.MAX_SAFE_INTEGER ? id : null;
}

/**
 * Linear-time e-mail shape check. The length is bounded before anything else
 * runs, and there are no nested quantifiers, so it cannot backtrack.
 */
export function isValidEmail(email: string): boolean {
  if (email.length < 3 || email.length > 254 || /\s/.test(email)) return false;

  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;

  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64) return false;

  return domain.includes(".") && !domain.startsWith(".") && !domain.endsWith(".") && !domain.includes("..");
}

/**
 * Hostname check, built from split() rather than a regex with a repeated
 * group, so there is no backtracking surface at all.
 */
export function isValidDomain(domain: string): boolean {
  if (domain.length < 4 || domain.length > 253) return false;
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  return labels.every(
    (label) =>
      label.length >= 1 &&
      label.length <= 63 &&
      /^[a-z0-9-]+$/.test(label) &&
      !label.startsWith("-") &&
      !label.endsWith("-"),
  );
}

/**
 * Duplicate-key detection for both runtimes. Postgres reports SQLSTATE 23505;
 * D1 reports it in the message text. Checking the code first keeps us off
 * string matching for the common case.
 */
export function isUniqueViolation(error: unknown): boolean {
  const typed = error as { code?: string; message?: string } | null;
  if (!typed) return false;
  if (typed.code === "23505" || typed.code === "SQLITE_CONSTRAINT_UNIQUE") return true;
  return typeof typed.message === "string" && typed.message.includes("UNIQUE constraint failed");
}
