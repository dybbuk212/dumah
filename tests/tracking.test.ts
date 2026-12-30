import { describe, expect, it } from "vitest";
import { applyTracking, mintTrackToken, verifyTrackToken } from "@/lib/mail/tracking";

const options = { baseUrl: "https://app.example.com/", campaignId: 4, contactId: 9, secret: "s3cret-value-for-tests", opens: true, clicks: true };

describe("tracking tokens", () => {
  it("round-trips a click token with its destination", async () => {
    const token = await mintTrackToken({ kind: "click", campaignId: 4, contactId: 9, url: "https://shop.example.com/a?x=1&y=2" }, options.secret);
    expect(await verifyTrackToken(token, options.secret)).toEqual({ kind: "click", campaignId: 4, contactId: 9, url: "https://shop.example.com/a?x=1&y=2" });
  });

  it("rejects a token signed with another secret", async () => {
    const token = await mintTrackToken({ kind: "open", campaignId: 4, contactId: 9 }, "another-secret-value-here-0000");
    expect(await verifyTrackToken(token, options.secret)).toBeNull();
  });

  it("cannot be turned into an open redirect by editing the payload", async () => {
    const token = await mintTrackToken({ kind: "click", campaignId: 4, contactId: 9, url: "https://good.example.com" }, options.secret);
    const [, signature] = token.split(".");
    const forged = btoa(JSON.stringify({ kind: "click", campaignId: 4, contactId: 9, url: "https://evil.example.com" })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
    expect(await verifyTrackToken(`${forged}.${signature}`, options.secret)).toBeNull();
  });

  it("refuses a javascript: destination even when correctly signed", async () => {
    const token = await mintTrackToken({ kind: "click", campaignId: 1, contactId: 1, url: "javascript:alert(1)" }, options.secret);
    expect(await verifyTrackToken(token, options.secret)).toBeNull();
  });

  it.each(["", "abc", "a.b.c", "!!!.???"])("rejects malformed token %j", async (token) => {
    expect(await verifyTrackToken(token, options.secret)).toBeNull();
  });
});

describe("applyTracking", () => {
  const html = '<html><body><p>Hi <a href="https://shop.example.com/sale?a=1&amp;b=2">sale</a> and <a class="x" href=\'http://other.example.org\'>other</a> <a href="mailto:me@x.com">mail</a> <a href="/relative">rel</a></p></body></html>';

  it("rewrites http(s) links and leaves mailto and relative links alone", async () => {
    const out = await applyTracking(html, options);
    expect(out.match(/https:\/\/app\.example\.com\/api\/track\/click\//g)).toHaveLength(2);
    expect(out).toContain('href="mailto:me@x.com"');
    expect(out).toContain('href="/relative"');
  });

  it("puts the destination inside the signed token", async () => {
    const out = await applyTracking(html, options);
    const token = out.split("/api/track/click/")[1].split('"')[0];
    expect((await verifyTrackToken(token, options.secret))?.url).toBe("https://shop.example.com/sale?a=1&b=2");
  });

  it("adds one open pixel before </body>", async () => {
    const out = await applyTracking(html, options);
    expect(out.match(/\/api\/track\/open\//g)).toHaveLength(1);
    expect(out.indexOf("/api/track/open/")).toBeLessThan(out.toLowerCase().indexOf("</body>"));
  });

  it("respects the clicks and opens switches", async () => {
    expect(await applyTracking(html, { ...options, clicks: false })).not.toContain("/api/track/click/");
    expect(await applyTracking(html, { ...options, opens: false })).not.toContain("/api/track/open/");
    expect(await applyTracking(html, { ...options, clicks: false, opens: false })).toBe(html);
  });

  it("does not track the unsubscribe link", async () => {
    const own = '<a href="https://app.example.com/api/unsubscribe?t=abc">stop</a>';
    expect(await applyTracking(own, { ...options, opens: false })).toBe(own);
  });

  it("handles hostile input quickly", async () => {
    const hostile = `${"<a ".repeat(20000)}<a href="https://x.com">`;
    const started = performance.now();
    await applyTracking(hostile, { ...options, opens: false });
    expect(performance.now() - started).toBeLessThan(500);
  });
});
