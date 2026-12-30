import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { isValidDomain, isValidEmail } from "@/lib/validate";

describe("isValidEmail", () => {
  it.each(["a@b.com", "first.last@example.co.uk", "user+tag@sub.domain.org"])("accepts %s", (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each([
    "",
    "no-at-sign",
    "@example.com",
    "user@",
    "two@@example.com",
    "user@nodot",
    "user@.example.com",
    "user@example.com.",
    "user@exa..mple.com",
    "user name@example.com",
    "user@exam ple.com",
    `${"a".repeat(70)}@example.com`,
  ])("rejects %s", (email) => {
    expect(isValidEmail(email)).toBe(false);
  });

  // These shapes are what a ReDoS payload looks like. The validator must bail
  // out on length, not grind through them.
  it.each([
    `${"a".repeat(254)}!@b.com`,
    `${"a".repeat(64)}@${"b".repeat(254)}.com`,
    `${"a,".repeat(5000)}@example.com`,
  ])("rejects adversarial input of length %d quickly", (email) => {
    const started = performance.now();
    expect(isValidEmail(email)).toBe(false);
    expect(performance.now() - started).toBeLessThan(10);
  });

  it("accepts a 254-character address that is otherwise valid", () => {
    const local = "a".repeat(60);
    const domain = `${"b".repeat(180)}.com`;
    const email = `${local}@${domain}`;
    expect(email.length).toBeLessThanOrEqual(254);
    expect(isValidEmail(email)).toBe(true);
  });
});

describe("isValidDomain", () => {
  it.each(["example.com", "mail.example.com", "a-b.co"])("accepts %s", (domain) => {
    expect(isValidDomain(domain)).toBe(true);
  });

  it.each([
    "",
    "example",
    "-example.com",
    "example.com-",
    "exa mple.com",
    "example..com",
    "Example.COM",
    `${"a".repeat(64)}.com`,
  ])("rejects %s", (domain) => {
    expect(isValidDomain(domain)).toBe(false);
  });

  it("bails out fast on a long hostile label", () => {
    const started = performance.now();
    expect(isValidDomain(`${"-a".repeat(5000)}.com`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(10);
  });
});
