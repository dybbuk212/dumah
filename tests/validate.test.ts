import { describe, expect, it } from "vitest";
import { isValidEmail, SEGMENT_OPTIONS, stringField, validName } from "@/lib/validate";
import { isUniqueViolation } from "@/lib/http";

describe("isValidEmail", () => {
  it("accepts ordinary addresses", () => {
    expect(isValidEmail("ava@example.com")).toBe(true);
    expect(isValidEmail("first.last+tag@sub.example.co")).toBe(true);
  });

  it("rejects malformed addresses", () => {
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("no-at-sign")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
    expect(isValidEmail("a@.b.com")).toBe(false);
    expect(isValidEmail("a@b..com")).toBe(false);
    expect(isValidEmail("a@@b.com")).toBe(false);
    expect(isValidEmail("a b@c.com")).toBe(false);
    expect(isValidEmail("@b.com")).toBe(false);
  });

  it("stays linear-time on adversarial input (ReDoS guard)", () => {
    const bait = "a".repeat(254) + "!@" + "b.".repeat(100) + "com";
    const start = performance.now();
    expect(isValidEmail(bait)).toBe(false);
    expect(isValidEmail("a".repeat(100000) + "@b.com")).toBe(false);
    expect(performance.now() - start).toBeLessThan(25);
  });
});

describe("stringField", () => {
  it("never coerces non-strings", () => {
    expect(stringField(["a@b.com"])).toBe("");
    expect(stringField({ email: "a@b.com" })).toBe("");
    expect(stringField(42)).toBe("");
    expect(stringField(null)).toBe("");
    expect(stringField("  Ava  ")).toBe("Ava");
    expect(stringField(undefined, "Newsletter")).toBe("Newsletter");
  });
});

describe("validName", () => {
  it("bounds length and requiredness", () => {
    expect(validName("", true)).toBe(false);
    expect(validName("", false)).toBe(true);
    expect(validName("Ava", true)).toBe(true);
    expect(validName("x".repeat(101), false)).toBe(false);
    expect(validName("x".repeat(100), true)).toBe(true);
  });
});

describe("SEGMENT_OPTIONS", () => {
  it("is a fixed whitelist", () => {
    expect(SEGMENT_OPTIONS).toContain("Newsletter");
    expect(SEGMENT_OPTIONS.length).toBeLessThanOrEqual(8);
  });
});

describe("isUniqueViolation", () => {
  it("matches Postgres code and D1 message", () => {
    expect(isUniqueViolation(Object.assign(new Error("dup"), { code: "23505" }))).toBe(true);
    expect(isUniqueViolation(new Error("UNIQUE constraint failed: contacts.email"))).toBe(true);
    expect(isUniqueViolation(new Error("some other failure mentioning UNIQUE in prose"))).toBe(false);
    expect(isUniqueViolation(new Error("syntax error"))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    // Drizzle wraps driver errors in a cause chain.
    expect(isUniqueViolation(new Error("query failed", { cause: Object.assign(new Error("duplicate key value violates unique constraint \"contacts_email_unique\""), { code: "23505" }) }))).toBe(true);
    expect(isUniqueViolation(Object.assign(new Error("wrapped"), { cause: new Error("UNIQUE constraint failed: contacts.email") }))).toBe(true);
  });
});
