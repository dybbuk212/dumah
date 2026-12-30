export type TrackPayload = { kind: "open" | "click"; campaignId: number; contactId: number; url?: string };

const encoder = new TextEncoder();

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4)), (char) => char.charCodeAt(0));
}

// Keys are domain-separated, so an unsubscribe token can never pass as a tracking token.
const key = (secret: string, usage: "sign" | "verify") =>
  crypto.subtle.importKey("raw", encoder.encode(`track:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, [usage]);

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The destination URL is inside the signed payload, so a click link can only
 * ever redirect to the URL that was in the email. It is not an open redirect.
 */
export async function mintTrackToken(payload: TrackPayload, secret: string): Promise<string> {
  const body = encoder.encode(JSON.stringify(payload));
  const signature = await crypto.subtle.sign("HMAC", await key(secret, "sign"), body);
  return `${toBase64Url(body)}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifyTrackToken(token: string, secret: string): Promise<TrackPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    const body = fromBase64Url(parts[0]);
    const valid = await crypto.subtle.verify("HMAC", await key(secret, "verify"), fromBase64Url(parts[1]), body);
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(body)) as Partial<TrackPayload>;
    if (payload.kind !== "open" && payload.kind !== "click") return null;
    if (!Number.isInteger(payload.campaignId) || !Number.isInteger(payload.contactId)) return null;
    if (payload.kind === "click" && (typeof payload.url !== "string" || !isHttpUrl(payload.url))) return null;
    return payload as TrackPayload;
  } catch {
    return null;
  }
}

/** Splits html into plain text and <a ...> tags with indexOf, so there is no regex to backtrack. */
function splitAnchors(html: string): Array<string | { tag: string }> {
  const parts: Array<string | { tag: string }> = [];
  let position = 0;
  while (position < html.length) {
    const open = html.indexOf("<a", position);
    if (open === -1) break;
    const after = html.charAt(open + 2);
    const isAnchor = after === " " || after === "\n" || after === "\t" || after === "\r";
    const close = isAnchor ? html.indexOf(">", open) : -1;
    if (!isAnchor || close === -1) {
      parts.push(html.slice(position, open + 2));
      position = open + 2;
      continue;
    }
    parts.push(html.slice(position, open));
    parts.push({ tag: html.slice(open, close + 1) });
    position = close + 1;
  }
  parts.push(html.slice(position));
  return parts;
}

async function rewriteTag(tag: string, rewrite: (url: string) => Promise<string>): Promise<string> {
  const lower = tag.toLowerCase();
  let at = lower.indexOf("href=");
  while (at !== -1 && at > 0 && !/\s/.test(lower.charAt(at - 1))) at = lower.indexOf("href=", at + 5);
  if (at === -1) return tag;

  const quote = tag.charAt(at + 5);
  if (quote !== '"' && quote !== "'") return tag;
  const end = tag.indexOf(quote, at + 6);
  if (end === -1) return tag;

  const url = tag.slice(at + 6, end).split("&amp;").join("&");
  if (!isHttpUrl(url)) return tag;
  return tag.slice(0, at + 6) + (await rewrite(url)) + tag.slice(end);
}

export type TrackingOptions = {
  baseUrl: string;
  campaignId: number;
  contactId: number;
  secret: string;
  opens: boolean;
  clicks: boolean;
};

export async function applyTracking(html: string, options: TrackingOptions): Promise<string> {
  const base = options.baseUrl.replace(/\/$/, "");
  let output = html;

  if (options.clicks) {
    const parts = splitAnchors(html);
    const rewritten = await Promise.all(
      parts.map(async (part) =>
        typeof part === "string"
          ? part
          : rewriteTag(part.tag, async (url) => {
              if (url.startsWith(`${base}/api/unsubscribe`) || url.startsWith(`${base}/api/track/`)) return url;
              const token = await mintTrackToken({ kind: "click", campaignId: options.campaignId, contactId: options.contactId, url }, options.secret);
              return `${base}/api/track/click/${token}`;
            }),
      ),
    );
    output = rewritten.join("");
  }

  if (options.opens) {
    const token = await mintTrackToken({ kind: "open", campaignId: options.campaignId, contactId: options.contactId }, options.secret);
    const pixel = `<img src="${base}/api/track/open/${token}" width="1" height="1" alt="" style="display:none" />`;
    const bodyEnd = output.toLowerCase().lastIndexOf("</body>");
    output = bodyEnd === -1 ? output + pixel : output.slice(0, bodyEnd) + pixel + output.slice(bodyEnd);
  }

  return output;
}
