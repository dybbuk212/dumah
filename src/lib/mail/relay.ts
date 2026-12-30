import type { Domain, RelayConfig, WorkspaceSettings } from "@/lib/types";

export type ResolvedRelay = { relay: RelayConfig; reason: string };

/**
 * Picks the relay for one recipient. Order: an explicit routing rule for the
 * recipient domain, then the sending domain's default, then the workspace
 * default, then the first enabled relay.
 */
export async function resolveRelay(
  domain: Domain,
  recipientEmail: string,
  relays: RelayConfig[],
  settings: WorkspaceSettings,
): Promise<ResolvedRelay> {
  const recipientDomain = recipientEmail.split("@")[1]?.toLowerCase() ?? "";
  const enabled = relays.filter((relay) => relay.enabled);
  if (enabled.length === 0) {
    throw new Error("No enabled SMTP relays configured — add one in Settings → SMTP");
  }

  const rule = settings.routing.find((candidate) =>
    candidate.recipientDomains.some((candidateDomain) => {
      const wanted = candidateDomain.toLowerCase();
      return recipientDomain === wanted || recipientDomain.endsWith(`.${wanted}`);
    }),
  );
  if (rule) {
    const target =
      rule.relayId != null ? enabled.find((relay) => relay.id === rule.relayId) : enabled.find((relay) => relay.provider === rule.provider);
    if (target) {
      return { relay: target, reason: `routing rule: ${recipientDomain} → ${target.provider} (${target.name})` };
    }
  }

  if (domain.defaultRelayId != null) {
    const target = enabled.find((relay) => relay.id === domain.defaultRelayId);
    if (target) return { relay: target, reason: `domain default: ${domain.domain} → ${target.provider} (${target.name})` };
  }

  if (settings.defaultRelayId != null) {
    const target = enabled.find((relay) => relay.id === settings.defaultRelayId);
    if (target) return { relay: target, reason: `workspace default → ${target.provider} (${target.name})` };
  }

  return { relay: enabled[0], reason: `fallback → ${enabled[0].provider} (${enabled[0].name})` };
}
