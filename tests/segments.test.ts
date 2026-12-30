import { describe, expect, it } from "vitest";
import { filterByRules, resolveAudience } from "@/lib/segments/resolve";
import type { Contact, Segment } from "@/lib/types";

const contact = (id: number, email: string, segment: string, status: Contact["status"] = "subscribed"): Contact => ({
  id, email, firstName: "A", lastName: "B", status, segment, createdAt: "", lastActiveAt: "",
});
const contacts = [
  contact(1, "a@gmail.com", "Engaged"),
  contact(2, "b@corp.com", "Engaged"),
  contact(3, "c@gmail.com", "VIP"),
  contact(4, "d@gmail.com", "Engaged", "unsubscribed"),
  contact(5, "e@gmail.com", "Engaged", "bounced"),
];
const segment = (name: string, rules: Segment["rules"], type: Segment["type"] = "rules"): Segment => ({ id: 1, name, description: "", type, rules, createdAt: "" });

describe("filterByRules", () => {
  it("matches on a field value", () => {
    expect(filterByRules(contacts, [{ field: "segment", operator: "is", value: "vip" }]).map((c) => c.id)).toEqual([3]);
  });
  it("requires every rule (AND)", () => {
    const rules = [{ field: "segment" as const, operator: "is" as const, value: "Engaged" }, { field: "emailDomain" as const, operator: "contains" as const, value: "gmail" }];
    expect(filterByRules(contacts, rules).map((c) => c.id)).toEqual([1, 4, 5]);
  });
  it("supports is_not", () => {
    expect(filterByRules(contacts, [{ field: "status", operator: "is_not", value: "subscribed" }]).map((c) => c.id)).toEqual([4, 5]);
  });
  it("matches nobody for a manual segment with no rules", () => {
    expect(filterByRules(contacts, [], "manual")).toEqual([]);
  });
});

describe("resolveAudience", () => {
  const data = { contacts, segments: [segment("Engaged readers", [{ field: "segment", operator: "is", value: "Engaged" }])] };

  it.each(["", "All subscribers", "all subscribed contacts"])("sends to every subscribed contact for %j", (label) => {
    const result = resolveAudience(data, label);
    expect(result.ok && result.contacts.map((c) => c.id)).toEqual([1, 2, 3]);
  });

  it("evaluates the rules of a named segment instead of comparing names", () => {
    const result = resolveAudience(data, "Engaged readers");
    expect(result.ok && result.contacts.map((c) => c.id)).toEqual([1, 2]);
  });

  it("never includes unsubscribed or bounced contacts", () => {
    const result = resolveAudience(data, "Engaged readers");
    expect(result.ok && result.contacts.some((c) => c.status !== "subscribed")).toBe(false);
  });

  it("refuses an unknown audience instead of emailing everyone", () => {
    const result = resolveAudience(data, "Enagaged readers");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/not a segment/);
  });
});
