import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyDomainWithRelay } from "@/lib/mail/verify-domain";
import type { RelayConfig } from "@/lib/types";

const relay = (overrides: Partial<RelayConfig>): RelayConfig => ({
  id: 1, name: "r", provider: "ses", transport: "http", endpoint: "", region: "us-east-1", poolName: null,
  authSecretRef: "KEY_A", secretRef: "KEY_B", maxMessagesPerSecond: 0, enabled: true, createdAt: "", updatedAt: "", ...overrides,
});
const env = { KEY_A: "a", KEY_B: "b" };

type Call = { method: string; url: string };
function stubFetch(routes: Record<string, unknown | { status: number; body: unknown }>) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
    calls.push({ method, url });
    const key = Object.keys(routes).find((candidate) => `${method} ${url}`.startsWith(candidate));
    if (!key) return new Response(`no route for ${method} ${url}`, { status: 599 });
    const value = routes[key] as { status?: number; body?: unknown };
    const hasStatus = typeof value === "object" && value !== null && "status" in value && "body" in value;
    return new Response(JSON.stringify(hasStatus ? value.body : value), { status: hasStatus ? (value.status as number) : 200, headers: { "content-type": "application/json" } });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe("Amazon SES", () => {
  const identities = "https://email.us-east-1.amazonaws.com/v2/email/identities";

  it("creates the identity and returns the DKIM CNAMEs while pending", async () => {
    stubFetch({ [`POST ${identities}`]: { VerifiedForSendingStatus: false, DkimAttributes: { Status: "PENDING", Tokens: ["t1", "t2", "t3"] } } });
    const result = await verifyDomainWithRelay("Example.com", relay({}), env);
    expect(result.status).toBe("pending");
    expect(result.providerRef).toBe("example.com");
    expect(result.records.filter((record) => record.purpose === "DKIM")).toEqual([
      { type: "CNAME", name: "t1._domainkey.example.com", value: "t1.dkim.amazonses.com", purpose: "DKIM", status: "pending" },
      expect.objectContaining({ name: "t2._domainkey.example.com" }),
      expect.objectContaining({ name: "t3._domainkey.example.com" }),
    ]);
    expect(result.records.find((record) => record.purpose === "DMARC")?.optional).toBe(true);
  });

  it("reports verified once SES says it can send", async () => {
    const calls = stubFetch({ [`GET ${identities}/example.com`]: { VerifiedForSendingStatus: true, DkimAttributes: { Status: "SUCCESS", Tokens: ["t1"] } } });
    const result = await verifyDomainWithRelay("example.com", relay({}), env, { providerRef: "example.com" });
    expect(result.status).toBe("verified");
    expect(calls[0].method).toBe("GET");
  });

  it("falls back to reading an identity that already exists", async () => {
    stubFetch({
      [`POST ${identities}`]: { status: 400, body: { __type: "AlreadyExistsException", message: "exists" } },
      [`GET ${identities}/example.com`]: { VerifiedForSendingStatus: false, DkimAttributes: { Status: "PENDING", Tokens: ["t1"] } },
    });
    expect((await verifyDomainWithRelay("example.com", relay({}), env)).status).toBe("pending");
  });

  it("names the missing secret instead of calling AWS", async () => {
    const calls = stubFetch({});
    await expect(verifyDomainWithRelay("example.com", relay({}), { KEY_A: "a" })).rejects.toThrow(/KEY_B/);
    expect(calls).toHaveLength(0);
  });
});

describe("Postmark", () => {
  const api = "https://api.postmarkapp.com";
  const pending = { ID: 77, Name: "example.com", DKIMVerified: false, ReturnPathDomainVerified: false, DKIMPendingHost: "pm._domainkey.example.com", DKIMPendingTextValue: "k=rsa; p=ABC", ReturnPathDomain: "pm-bounces.example.com", ReturnPathDomainCNAMEValue: "pm.mtasv.net" };

  it("creates the domain and lists DKIM and return-path records", async () => {
    const calls = stubFetch({ [`POST ${api}/domains`]: { ID: 77 }, [`GET ${api}/domains/77`]: pending });
    const result = await verifyDomainWithRelay("example.com", relay({ provider: "postmark" }), env);
    expect(result.providerRef).toBe("77");
    expect(result.status).toBe("pending");
    expect(result.records.map((record) => record.purpose)).toEqual(["DKIM", "RETURN_PATH", "DMARC"]);
    expect(calls.some((call) => call.url.includes("verifyDkim"))).toBe(false);
  });

  it("asks Postmark to re-check DNS, and needs both flags to be verified", async () => {
    const calls = stubFetch({
      [`PUT ${api}/domains/77/verifyDkim`]: {},
      [`PUT ${api}/domains/77/verifyReturnPath`]: {},
      [`GET ${api}/domains/77`]: { ...pending, DKIMVerified: true, ReturnPathDomainVerified: false },
    });
    const half = await verifyDomainWithRelay("example.com", relay({ provider: "postmark" }), env, { providerRef: "77" });
    expect(half.status).toBe("pending");
    expect(half.detail).toMatch(/return-path/);
    expect(calls.filter((call) => call.method === "PUT")).toHaveLength(2);

    stubFetch({ [`GET ${api}/domains/77`]: { ...pending, DKIMVerified: true, ReturnPathDomainVerified: true } });
    expect((await verifyDomainWithRelay("example.com", relay({ provider: "postmark" }), env, { providerRef: "77" })).status).toBe("verified");
  });

  it("needs the Account token, which is the relay's second secret", async () => {
    stubFetch({});
    await expect(verifyDomainWithRelay("example.com", relay({ provider: "postmark", secretRef: null }), env)).rejects.toThrow(/account token/i);
  });
});

describe("Resend", () => {
  const api = "https://api.resend.com";
  const domain = { status: "pending", records: [
    { record: "SPF", name: "send", type: "MX", value: "feedback-smtp.us-east-1.amazonses.com", priority: 10, status: "not_started" },
    { record: "DKIM", name: "resend._domainkey", type: "TXT", value: "p=ABC", status: "pending" },
  ] };

  it("maps Resend's records to full hostnames", async () => {
    stubFetch({ [`POST ${api}/domains`]: { id: "d1" }, [`GET ${api}/domains/d1`]: domain });
    const result = await verifyDomainWithRelay("example.com", relay({ provider: "resend" }), env);
    expect(result.providerRef).toBe("d1");
    expect(result.records[0]).toMatchObject({ type: "MX", name: "send.example.com", purpose: "SPF", priority: 10 });
    expect(result.records[1]).toMatchObject({ type: "TXT", name: "resend._domainkey.example.com", purpose: "DKIM" });
  });

  it("is verified only when Resend says so", async () => {
    stubFetch({ [`POST ${api}/domains/d1/verify`]: {}, [`GET ${api}/domains/d1`]: { ...domain, status: "verified" } });
    expect((await verifyDomainWithRelay("example.com", relay({ provider: "resend" }), env, { providerRef: "d1" })).status).toBe("verified");
  });

  it("explains that a sending-only key cannot manage domains", async () => {
    stubFetch({ [`POST ${api}/domains`]: { status: 401, body: { message: "restricted" } }, [`GET ${api}/domains`]: { data: [] } });
    await expect(verifyDomainWithRelay("example.com", relay({ provider: "resend" }), env)).rejects.toThrow(/full-access/);
  });
});

describe("your own server (DNS check)", () => {
  const doh = "https://cloudflare-dns.com/dns-query?name=";
  const answer = (value: string) => ({ Answer: [{ type: 16, data: `"${value}"` }] });

  it("is verified when SPF, DKIM and DMARC are all in DNS", async () => {
    stubFetch({
      [`GET ${doh}example.com&`]: answer("v=spf1 ip4:1.2.3.4 ~all"),
      [`GET ${doh}dumah._domainkey.example.com&`]: answer("v=DKIM1; k=rsa; p=ABC"),
      [`GET ${doh}_dmarc.example.com&`]: answer("v=DMARC1; p=none"),
    });
    const result = await verifyDomainWithRelay("example.com", relay({ provider: "powermta", transport: "smtp-bridge" }), env);
    expect(result.status).toBe("verified");
    expect(result.records.every((record) => record.status === "verified")).toBe(true);
  });

  it("does not count a revoked DKIM key or a bare -all SPF as working", async () => {
    stubFetch({
      [`GET ${doh}example.com&`]: answer("v=spf1 -all"),
      [`GET ${doh}dumah._domainkey.example.com&`]: answer("v=DKIM1; p="),
      [`GET ${doh}_dmarc.example.com&`]: answer("v=DMARC1; p=reject"),
    });
    const result = await verifyDomainWithRelay("example.com", relay({ provider: "powermta", transport: "smtp-bridge" }), env);
    expect(result.status).toBe("pending");
    expect(result.detail).toBe("Missing in DNS: SPF, DKIM.");
  });

  it("uses the DKIM selector saved on the domain", async () => {
    const calls = stubFetch({
      [`GET ${doh}example.com&`]: answer("v=spf1 ip4:1.2.3.4 -all"),
      [`GET ${doh}mail1._domainkey.example.com&`]: answer("v=DKIM1; k=rsa; p=ABC"),
      [`GET ${doh}_dmarc.example.com&`]: answer("v=DMARC1; p=none"),
    });
    const result = await verifyDomainWithRelay("example.com", relay({ provider: "powermta", transport: "smtp-bridge" }), env, { selector: "mail1" });
    expect(result.status).toBe("verified");
    expect(calls.some((call) => call.url.includes("mail1._domainkey"))).toBe(true);
  });

  it("lists exactly what is missing", async () => {
    stubFetch({
      [`GET ${doh}example.com&`]: answer("v=spf1 ip4:1.2.3.4 -all"),
      [`GET ${doh}dumah._domainkey.example.com&`]: {},
      [`GET ${doh}_dmarc.example.com&`]: {},
    });
    const result = await verifyDomainWithRelay("example.com", relay({ provider: "powermta", transport: "smtp-bridge" }), env);
    expect(result.status).toBe("pending");
    expect(result.detail).toBe("Missing in DNS: DKIM, DMARC.");
  });
});
