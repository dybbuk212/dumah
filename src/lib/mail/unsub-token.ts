const encoder = new TextEncoder();

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function mintUnsubscribeToken(campaignId: number, contactId: number, secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365;
  const payload = `${campaignId}:${contactId}:${exp}`;
  const key = await importKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${btoa(payload)}.${btoa(String.fromCharCode(...new Uint8Array(sig)))}`;
}

export async function verifyUnsubscribeToken(token: string, secret: string): Promise<{ campaignId: number; contactId: number } | null> {
  const [payloadB64, sigB64] = token.split(".");
  if (!payloadB64 || !sigB64) return null;
  let payload: string;
  try {
    payload = atob(payloadB64);
  } catch {
    return null;
  }
  const [c, u, exp] = payload.split(":");
  if (Number(exp) < Math.floor(Date.now() / 1000)) return null;
  const key = await importKey(secret);
  const sig = Uint8Array.from(atob(sigB64), (char) => char.charCodeAt(0));
  const ok = await crypto.subtle.verify("HMAC", key, sig, encoder.encode(payload));
  if (!ok) return null;
  return { campaignId: Number(c), contactId: Number(u) };
}
