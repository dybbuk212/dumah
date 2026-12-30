// Single-admin session, signed with HMAC. Uses Web Crypto only, so it runs in
// middleware, route handlers, Node.js and Cloudflare Workers.
export const SESSION_COOKIE = "dumah_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 7;

export function authConfig() {
  const password = process.env.DUMAH_ADMIN_PASSWORD ?? "";
  const secret = process.env.DUMAH_SESSION_SECRET ?? "";
  return {
    // wrangler.jsonc sets DUMAH_REQUIRE_AUTH, so a deploy without secrets stays locked.
    enabled: process.env.DUMAH_REQUIRE_AUTH === "true" || password !== "",
    configured: password.length >= 12 && secret.length >= 32,
    password,
    secret,
  };
}

async function hmac(key: string, message: string) {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function sameString(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

export async function passwordMatches(attempt: string) {
  const { password, secret } = authConfig();
  return sameString(await hmac(secret, attempt), await hmac(secret, password));
}

// The password is part of the signing key, so changing it signs everyone out.
const signingKey = () => `${authConfig().secret}:${authConfig().password}`;

export async function createSession() {
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  return `${expires}.${await hmac(signingKey(), expires)}`;
}

export async function isValidSession(token: string | undefined) {
  if (!token) return false;
  const [expires, signature] = token.split(".");
  if (!expires || !signature || Number(expires) < Date.now() / 1000) return false;
  return sameString(signature, await hmac(signingKey(), expires));
}
