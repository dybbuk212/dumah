import type { Contact, DashboardData, Segment, SegmentRule } from "@/lib/types";

/** Labels that mean "everyone who is subscribed". */
const EVERYONE = new Set(["", "all subscribers", "all subscribed contacts"]);

function matches(contact: Contact, rule: SegmentRule): boolean {
  const actual = (rule.field === "emailDomain" ? (contact.email.split("@")[1] ?? "") : contact[rule.field]).toLowerCase();
  const wanted = rule.value.trim().toLowerCase();
  if (rule.operator === "contains") return actual.includes(wanted);
  return rule.operator === "is" ? actual === wanted : actual !== wanted;
}

/** Every rule must match (AND). A manual segment with no rules matches nobody. */
export function filterByRules(contacts: Contact[], rules: SegmentRule[], type: Segment["type"] = "rules"): Contact[] {
  if (type === "manual" && rules.length === 0) return [];
  return contacts.filter((contact) => rules.every((rule) => matches(contact, rule)));
}

export type AudienceResult = { ok: true; contacts: Contact[] } | { ok: false; error: string };

/**
 * Works out who a campaign goes to. An audience that is neither "everyone" nor
 * a real segment is an error: guessing would email the whole list on a typo.
 */
export function resolveAudience(data: Pick<DashboardData, "contacts" | "segments">, audience: string): AudienceResult {
  const subscribed = data.contacts.filter((contact) => contact.status === "subscribed");
  const label = audience.trim().toLowerCase();
  if (EVERYONE.has(label)) return { ok: true, contacts: subscribed };

  const segment = data.segments.find((candidate) => candidate.name.toLowerCase() === label);
  if (!segment) return { ok: false, error: `Audience “${audience}” is not a segment. Create the segment first, or choose All subscribers.` };
  return { ok: true, contacts: filterByRules(subscribed, segment.rules, segment.type) };
}
