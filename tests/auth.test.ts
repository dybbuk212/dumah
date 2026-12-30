import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { constantTimeEqual, mintSessionCookie, verifySessionCookie } from "@/lib/auth/session";
import { middleware } from "@/middleware";

describe("session cookie helpers", () => {
  it("mints and verifies a cookie", async () => {
    const { cookie } = await mintSessionCookie("test-secret", "admin");
    expect(await verifySessionCookie(cookie, "test-secret")).toBe(true);
  });

  it("rejects a cookie signed with a different secret", async () => {
    const { cookie } = await mintSessionCookie("secret-a", "admin");
    expect(await verifySessionCookie(cookie, "secret-b")).toBe(false);
  });

  it("rejects a tampered payload", async () => {
    const { cookie } = await mintSessionCookie("test-secret", "admin");
    const [payloadBase64, signatureBase64] = cookie.split(".");
    const payload = JSON.parse(atob(payloadBase64)) as { sub: string };
    payload.sub = "attacker";
    expect(await verifySessionCookie(`${btoa(JSON.stringify(payload))}.${signatureBase64}`, "test-secret")).toBe(false);
  });

  it("rejects a tampered signature", async () => {
    const { cookie } = await mintSessionCookie("test-secret", "admin");
    const [payloadBase64, signatureBase64] = cookie.split(".");
    expect(await verifySessionCookie(`${payloadBase64}.${signatureBase64}AAAA`, "test-secret")).toBe(false);
  });

  it("rejects an expired cookie", async () => {
    const { cookie } = await mintSessionCookie("test-secret", "admin");
    const [payloadBase64, signatureBase64] = cookie.split(".");
    const payload = JSON.parse(atob(payloadBase64)) as { exp: number };
    payload.exp = Date.now() - 1000;
    expect(await verifySessionCookie(`${btoa(JSON.stringify(payload))}.${signatureBase64}`, "test-secret")).toBe(false);
  });

  it.each(["not-a-cookie", "", ".", "a.b.c"])("rejects malformed cookie %j", async (cookie) => {
    expect(await verifySessionCookie(cookie, "secret")).toBe(false);
  });
});

describe("constantTimeEqual", () => {
  it("matches identical strings", async () => {
    expect(await constantTimeEqual("a", "a")).toBe(true);
  });

  it("rejects different strings", async () => {
    expect(await constantTimeEqual("a", "b")).toBe(false);
  });

  it("rejects different lengths", async () => {
    expect(await constantTimeEqual("a", "aa")).toBe(false);
  });

  it("rejects empty against non-empty", async () => {
    expect(await constantTimeEqual("", "a")).toBe(false);
  });
});

describe("when sign-in is required", () => {
  const visit = async (path: string, headers: Record<string, string> = {}) =>
    middleware(new NextRequest(`http://localhost${path}`, { headers }));
  const setEnv = (flag: string, password: string, secret: string) => {
    vi.stubEnv("DUMAH_REQUIRE_AUTH", flag);
    vi.stubEnv("DUMAH_API_KEY", password);
    vi.stubEnv("DUMAH_ADMIN_PASSWORD", "");
    vi.stubEnv("DUMAH_SESSION_SECRET", secret);
  };
  afterEach(() => vi.unstubAllEnvs());

  it("is open when no password is configured, and skips the login page", async () => {
    setEnv("", "", "");
    expect((await visit("/api/data")).status).toBe(200);
    expect((await visit("/login")).headers.get("location")).toBe("http://localhost/");
  });

  it("stays locked on Cloudflare when the secrets are missing", async () => {
    setEnv("true", "", "");
    expect((await visit("/api/data")).status).toBe(401);
    expect((await visit("/api/data", { authorization: "Bearer " })).status).toBe(401);
    expect((await visit("/api/data", { cookie: "dumah_session=a.b" })).status).toBe(401);
    const attempt = new NextRequest("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ password: "" }) });
    expect((await login(attempt)).status).toBe(503);
  });

  it("asks for the password once one is configured", async () => {
    setEnv("", "a-real-password", "a-real-session-secret");
    expect((await visit("/api/data")).status).toBe(401);
    expect((await visit("/api/data", { authorization: "Bearer a-real-password" })).status).toBe(200);
  });
});

describe("credential rules", () => {
  const visit = (headers: Record<string, string>) => middleware(new NextRequest("http://localhost/api/data", { headers }));
  const configure = (password: string, secret: string) => {
    vi.stubEnv("DUMAH_REQUIRE_AUTH", "true");
    vi.stubEnv("DUMAH_API_KEY", password);
    vi.stubEnv("DUMAH_ADMIN_PASSWORD", "");
    vi.stubEnv("DUMAH_SESSION_SECRET", secret);
  };
  const attempt = (password: string, url = "http://localhost/api/auth/login", headers: Record<string, string> = {}) =>
    login(new NextRequest(url, { method: "POST", headers, body: JSON.stringify({ password }) }));
  afterEach(() => vi.unstubAllEnvs());

  it("refuses to sign anyone in when the password or secret is too short", async () => {
    configure("short", "x".repeat(40));
    expect((await attempt("short")).status).toBe(503);
    configure("a-long-enough-password", "short-secret");
    expect((await attempt("a-long-enough-password")).status).toBe(503);
  });

  it("does not accept a short bearer token", async () => {
    configure("short", "x".repeat(40));
    expect((await visit({ authorization: "Bearer short" })).status).toBe(401);
  });

  it("does not accept a session cookie signed with a short secret", async () => {
    configure("a-long-enough-password", "tiny");
    const { cookie } = await mintSessionCookie("tiny", "admin");
    expect((await visit({ cookie: `dumah_session=${cookie}` })).status).toBe(401);
  });

  it("rejects an over-long password instead of truncating it", async () => {
    const password = "p".repeat(300);
    configure(password, "x".repeat(40));
    expect((await attempt(password)).status).toBe(401);
  });

  it("marks the session cookie Secure over https, including behind a proxy", async () => {
    configure("a-long-enough-password", "x".repeat(40));
    const direct = await attempt("a-long-enough-password", "https://dumah.example.com/api/auth/login");
    expect(direct.headers.get("set-cookie")).toMatch(/;\s*Secure/i);
    const proxied = await attempt("a-long-enough-password", "http://localhost/api/auth/login", { "x-forwarded-proto": "https" });
    expect(proxied.headers.get("set-cookie")).toMatch(/;\s*Secure/i);
  });

  it("signs in with the right password and sets an HttpOnly cookie", async () => {
    configure("a-long-enough-password", "x".repeat(40));
    const response = await attempt("a-long-enough-password");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(/HttpOnly/i);
  });
});
