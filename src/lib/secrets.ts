/** Secret API keys are stored as `sha256:<hash>:<last4>`; the plain key is never persisted. */
export async function storedSecret(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `sha256:${hex}:${key.slice(-4)}`;
}

/** What is safe to send to the browser. Also masks rows saved before hashing existed. */
export const maskSecret = (stored: string) => `sk_…${stored.slice(-4)}`;
