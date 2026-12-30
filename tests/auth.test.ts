import { describe, expect, it } from "vitest";
import { constantTimeEqual, mintSessionCookie, verifySessionCookie } from "@/lib/auth/session";

describe("session cookie helpers", () => {
  it("mints and verifies", async () => {
    const { cookie } = await mintSessionCookie("test-secret", "admin");
    expect(await verifySessionCookie(cookie, "test-secret")).toBe(true);
  });

  it("rejects wrong secret", async () => {
    const { cookie } = await mintSessionCookie("secret-a", "admin");
    expect(await verifySessionCookie(cookie, "secret-b")).toBe(false);
  });

  it("rejects tampered payload", async () => {
    const { cookie } = await mintSessionCookie("test-secret", "admin");
    const [, sigB64] = cookie.split(".");
    const payload = JSON.parse(atob(cookie.split(".")[0])) as { sub: string };
    payload.sub = "attacker";
    expect(await verifySessionCookie(`${btoa(JSON.stringify(payload))}.${sigB64}`, "test-secret")).toBe(false);
  });

  it("rejects malformed cookie", async () => {
    expect(await verifySessionCookie("not-a-cookie", "secret")).toBe(false);
    expect(await verifySessionCookie("", "secret")).toBe(false);
  });
});

describe("constantTimeEqual", () => {
  it("matches identical", async () => {
    expect(await constantTimeEqual("a", "a")).toBe(true);
  });
  it("rejects different", async () => {
    expect(await constantTimeEqual("a", "b")).toBe(false);
  });
  it("rejects different length", async () => {
    expect(await constantTimeEqual("a", "aa")).toBe(false);
  });
});
