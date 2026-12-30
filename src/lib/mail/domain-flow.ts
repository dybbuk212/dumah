import { readEnv } from "@/lib/env";
import type { WorkspaceStore } from "@/lib/storage/types";
import type { Domain } from "@/lib/types";
import { baselineDnsRecords, dnssecGuidance } from "./dns-records";
import { verifyDomainWithRelay } from "./verify-domain";

export type DomainFlowResult =
  | { ok: true; domain: Domain; detail: string; dnssec: ReturnType<typeof dnssecGuidance> }
  | { ok: false; status: number; error: string; dnssec: ReturnType<typeof dnssecGuidance> };

/**
 * Registers a domain with the relay that will send for it, or re-checks it if
 * that was already done. The status only becomes "verified" when the provider
 * (or DNS, for your own server) says so.
 *
 * With no relay there is no provider to ask, so the baseline records a domain
 * needs are returned instead. A domain is never a dead end.
 */
export async function runDomainVerification(store: WorkspaceStore, domain: Domain): Promise<DomainFlowResult> {
  const dnssec = dnssecGuidance(domain.domain, readEnv("DNS_REGISTRAR") ?? "");
  const [relays, settings] = await Promise.all([store.listRelays(), store.getSettings()]);
  const enabled = relays.filter((relay) => relay.enabled);
  const relay =
    enabled.find((candidate) => candidate.id === domain.defaultRelayId) ?? enabled.find((candidate) => candidate.id === settings.defaultRelayId) ?? enabled[0];

  if (!relay) {
    const updated = await store.updateDomainVerification(domain.id, {
      dnsRecords: baselineDnsRecords(domain.domain, domain.dkimSelector ?? undefined),
    });
    if (!updated) return { ok: false, status: 404, error: "Domain not found.", dnssec };
    return {
      ok: true,
      domain: updated,
      detail: "Baseline records for your own mail server. Connect a relay in Settings → SMTP to get provider-specific values instead.",
      dnssec,
    };
  }

  const env: Record<string, string | undefined> = {};
  for (const name of [relay.authSecretRef, relay.secretRef]) if (name) env[name] = readEnv(name);

  let result;
  try {
    result = await verifyDomainWithRelay(domain.domain, relay, env, { providerRef: domain.providerRef, selector: domain.dkimSelector });
  } catch (error) {
    return { ok: false, status: 502, error: error instanceof Error ? error.message : "The provider could not be reached.", dnssec };
  }

  const updated = await store.updateDomainVerification(domain.id, {
    status: result.status === "verified" ? "verified" : "pending",
    dnsRecords: result.records,
    providerRef: result.providerRef ?? domain.providerRef,
    lastVerifiedAt: result.status === "verified" ? new Date().toISOString() : domain.lastVerifiedAt,
  });
  if (!updated) return { ok: false, status: 404, error: "Domain not found.", dnssec };
  return { ok: true, domain: updated, detail: result.detail, dnssec };
}
