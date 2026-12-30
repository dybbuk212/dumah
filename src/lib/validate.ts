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
