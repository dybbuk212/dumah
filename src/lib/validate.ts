/** Linear-time e-mail shape check. The length is bounded before anything else runs. */
export function isValidEmail(email: string): boolean {
  if (email.length < 3 || email.length > 254 || /\s/.test(email)) return false;

  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;

  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64) return false;

  return domain.includes(".") && !domain.startsWith(".") && !domain.endsWith(".") && !domain.includes("..");
}

/** Whitelist of segment names a contact can be assigned to. */
export const SEGMENT_OPTIONS = ["Newsletter", "Engaged", "Customers", "VIP"] as const;

/** Type-safe string field: never coerce arrays or objects. */
export function stringField(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

/** Bounded name fields (1–100 chars, lastName optional). */
export function validName(value: string, required: boolean): boolean {
  if (value.length > 100) return false;
  return required ? value.length > 0 : true;
}
