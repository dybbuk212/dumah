export const SESSION_COOKIE = "dumah_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type SessionPayload = { sub: string; iat: number; exp: number };

const encoder = new TextEncoder();

async function sign(secret: string, payloadJson: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadJson));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

export async function mintSessionCookie(secret: string, subject = "admin"): Promise<{ cookie: string; maxAge: number }> {
  const payload: SessionPayload = { sub: subject, iat: Date.now(), exp: Date.now() + SESSION_TTL_SECONDS * 1000 };
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = btoa(payloadJson);
  return { cookie: `${payloadB64}.${await sign(secret, payloadJson)}`, maxAge: SESSION_TTL_SECONDS };
}

export async function verifySessionCookie(cookie: string, secret: string): Promise<boolean> {
  const parts = cookie.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  try {
    const payloadJson = atob(payloadB64);
    const payload = JSON.parse(payloadJson) as SessionPayload;
    if (!payload.sub || !payload.exp || payload.exp < Date.now()) return false;
    const expected = await sign(secret, payloadJson);
    return constantTimeEqualString(sigB64, expected);
  } catch {
    return false;
  }
}

export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const da = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(a)));
  const db = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(b)));
  let diff = 0;
  for (let i = 0; i < da.length; i += 1) diff |= da[i] ^ db[i];
  return diff === 0 && a.length === b.length;
}

function constantTimeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Auth is on when DUMAH_REQUIRE_AUTH is "true" (set in wrangler.jsonc, so a
 * Cloudflare deploy fails closed) or when a password is configured locally.
 * The bearer token / login password is DUMAH_API_KEY (DUMAH_ADMIN_PASSWORD is
 * accepted as an alias).
 */
export function authConfig() {
  const password = process.env.DUMAH_API_KEY || process.env.DUMAH_ADMIN_PASSWORD || "";
  const secret = process.env.DUMAH_SESSION_SECRET ?? "";
  return {
    enabled: process.env.DUMAH_REQUIRE_AUTH === "true" || password !== "",
    configured: password.length >= 12 && secret.length >= 32,
    password,
    secret,
  };
}
