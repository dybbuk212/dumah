const encoder = new TextEncoder();

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

/** One-click unsubscribe tokens live for a year and are bound to one campaign + contact. */
export async function mintUnsubscribeToken(campaignId: number, contactId: number, secret: string): Promise<string> {
  const expires = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365;
  const payload = `${campaignId}:${contactId}:${expires}`;
  const key = await importKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${btoa(payload)}.${toBase64(new Uint8Array(signature))}`;
}

export async function verifyUnsubscribeToken(token: string, secret: string): Promise<{ campaignId: number; contactId: number } | null> {
  const [payloadBase64, signatureBase64] = token.split(".");
  if (!payloadBase64 || !signatureBase64) return null;

  let payload: string;
  try {
    payload = atob(payloadBase64);
  } catch {
    return null;
  }
  const [campaignPart, contactPart, expiresPart] = payload.split(":");
  const campaignId = Number(campaignPart);
  const contactId = Number(contactPart);
  const expires = Number(expiresPart);
  if (!Number.isInteger(campaignId) || !Number.isInteger(contactId) || !Number.isFinite(expires)) return null;
  if (expires < Math.floor(Date.now() / 1000)) return null;

  const key = await importKey(secret);
  let valid = false;
  try {
    valid = await crypto.subtle.verify("HMAC", key, fromBase64(signatureBase64), encoder.encode(payload));
  } catch {
    return null;
  }
  return valid ? { campaignId, contactId } : null;
}
