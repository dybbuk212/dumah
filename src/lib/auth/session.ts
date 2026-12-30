export const SESSION_COOKIE = "dumah_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type SessionPayload = { sub: string; iat: number; exp: number };

const encoder = new TextEncoder();
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

export async function mintSessionCookie(secret: string, subject = "admin"): Promise<{ cookie: string; maxAge: number }> {
  const payload: SessionPayload = {
    sub: subject,
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  const payloadJson = JSON.stringify(payload);
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadJson));
  return { cookie: `${btoa(payloadJson)}.${toBase64(new Uint8Array(signature))}`, maxAge: SESSION_TTL_SECONDS };
}

export async function verifySessionCookie(cookie: string, secret: string): Promise<boolean> {
  const parts = cookie.split(".");
  if (parts.length !== 2) return false;
  const [payloadBase64, signatureBase64] = parts;

  let payloadJson: string;
  let payload: SessionPayload;
  try {
    payloadJson = atob(payloadBase64);
    payload = JSON.parse(payloadJson) as SessionPayload;
  } catch {
    return false;
  }
  if (!payload.sub || !payload.exp || payload.exp < Date.now()) return false;

  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  try {
    return await crypto.subtle.verify("HMAC", key, fromBase64(signatureBase64), encoder.encode(payloadJson));
  } catch {
    return false;
  }
}

/** Constant-time comparison via fixed-length digests, so length leaks nothing. */
export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const digestA = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(a)));
  const digestB = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(b)));
  let difference = 0;
  for (let index = 0; index < digestA.length; index += 1) difference |= digestA[index] ^ digestB[index];
  return difference === 0;
}

/** Empty when no password is configured. Credentials never live in source. */
export const adminPassword = () => process.env.DUMAH_API_KEY || process.env.DUMAH_ADMIN_PASSWORD || "";
export const sessionSecret = () => process.env.DUMAH_SESSION_SECRET || "";

/**
 * Whether visitors must sign in.
 *   DUMAH_REQUIRE_AUTH="true"   always (set in wrangler.jsonc, so Cloudflare stays locked)
 *   DUMAH_REQUIRE_AUTH="false"  never
 *   not set                     only when a password is configured (local and preview)
 */
export function authRequired(): boolean {
  const flag = process.env.DUMAH_REQUIRE_AUTH;
  if (flag === "true") return true;
  if (flag === "false") return false;
  return adminPassword() !== "";
}

export const MIN_PASSWORD_LENGTH = 12;
export const MIN_SECRET_LENGTH = 32;
export const MAX_PASSWORD_LENGTH = 256;

/** True when the configured password and session secret are long enough to trust. */
export function credentialsValid(): boolean {
  return adminPassword().length >= MIN_PASSWORD_LENGTH && sessionSecret().length >= MIN_SECRET_LENGTH;
}
