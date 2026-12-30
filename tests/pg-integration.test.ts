// Opt-in: runs against a real PostgreSQL database and cleans up after itself.
//   DUMAH_PG_TESTS=1 DATABASE_URL=postgresql://... npx vitest run tests/pg-integration.test.ts
import { afterAll, describe, expect, it } from "vitest";
import { PostgresStore } from "@/lib/storage/postgres";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const store = new PostgresStore();
const tag = `pgtest${Date.now()}`;
const email = (name: string) => `${name}.${tag}@example.org`;

describe.skipIf(!process.env.DUMAH_PG_TESTS)("PostgresStore (live database)", () => {
  afterAll(async () => {
    await pool.query("DELETE FROM contacts WHERE email LIKE $1", [`%.${tag}@example.org`]);
    await pool.query("DELETE FROM suppressions WHERE email LIKE $1", [`%.${tag}@example.org`]);
    await pool.query("DELETE FROM bounce_events WHERE email LIKE $1", [`%.${tag}@example.org`]);
    await pool.query("DELETE FROM domains WHERE domain LIKE $1", [`%${tag}.example.com`]);
    await pool.query("DELETE FROM campaigns WHERE name LIKE $1", [`${tag}%`]);
    await pool.end();
  });

  it("suppress: permanent beats temporary, never the other way, and syncs contact status", async () => {
    await store.createContact({ email: email("a"), firstName: "A" });
    const soon = new Date(Date.now() + 86_400_000).toISOString();
    expect(await store.suppress({ email: email("a"), reason: "hard_bounce", source: "t", detail: "temp", expiresAt: soon })).toBe(true);
    expect((await pool.query("SELECT status FROM contacts WHERE email=$1", [email("a")])).rows[0].status).toBe("subscribed");

    expect(await store.suppress({ email: email("a"), reason: "complaint", source: "t", detail: "perm" })).toBe(true);
    expect((await pool.query("SELECT status FROM contacts WHERE email=$1", [email("a")])).rows[0].status).toBe("complained");
    expect(await store.suppress({ email: email("a"), reason: "hard_bounce", source: "t", detail: "later", expiresAt: soon })).toBe(false);
    const row = (await pool.query("SELECT reason, expires_at FROM suppressions WHERE email=$1", [email("a")])).rows[0];
    expect(row).toMatchObject({ reason: "complaint", expires_at: null });
  });

  it("filterSuppressed honours expiry", async () => {
    await store.suppress({ email: email("old"), reason: "hard_bounce", source: "t", detail: "x", expiresAt: new Date(Date.now() - 1000).toISOString() });
    await store.suppress({ email: email("live"), reason: "hard_bounce", source: "t", detail: "x" });
    expect(await store.filterSuppressed([email("old"), email("live"), email("none")])).toEqual([email("live")]);
  });

  it("a lapsed temporary suppression can be applied again", async () => {
    expect(await store.suppress({ email: email("old"), reason: "hard_bounce", source: "t", detail: "again" })).toBe(true);
    expect(await store.filterSuppressed([email("old")])).toEqual([email("old")]);
  });

  it("soft-bounce streak counts, resets, and restarts outside the window", async () => {
    await store.createContact({ email: email("soft"), firstName: "S" });
    expect(await store.recordSoftBounce(email("soft"), 30)).toBe(1);
    expect(await store.recordSoftBounce(email("soft"), 30)).toBe(2);
    expect(await store.recordSoftBounce(email("SOFT"), 30)).toBe(3);
    await store.resetSoftBounce(email("soft"));
    expect(await store.recordSoftBounce(email("soft"), 30)).toBe(1);
    await pool.query("UPDATE contacts SET last_soft_bounce_at = now() - interval '40 days', soft_bounce_count = 2 WHERE email=$1", [email("soft")]);
    expect(await store.recordSoftBounce(email("soft"), 30)).toBe(1);
    expect(await store.recordSoftBounce("nobody@example.org", 30)).toBe(0);
  });

  it("records bounce events", async () => {
    await store.recordBounceEvent({ provider: "ses", email: email("evt").toUpperCase(), eventType: "bounce", bounceType: "permanent", smtpResponse: "550" });
    expect((await pool.query("SELECT provider, bounce_type FROM bounce_events WHERE email=$1", [email("evt")])).rows).toEqual([{ provider: "ses", bounce_type: "permanent" }]);
  });

  it("counts an open or click once per contact, but stores every event", async () => {
    const campaign = await store.createCampaign({ name: `${tag}-track`, subject: "s", content: "<p>x</p>" });
    const contact = await store.createContact({ email: email("track"), firstName: "T" });
    expect(await store.recordEmailEvent({ eventType: "open", campaignId: campaign.id, contactId: contact.id })).toBe(true);
    expect(await store.recordEmailEvent({ eventType: "open", campaignId: campaign.id, contactId: contact.id })).toBe(false);
    expect(await store.recordEmailEvent({ eventType: "click", campaignId: campaign.id, contactId: contact.id, url: "https://x.com" })).toBe(true);
    expect((await store.getCampaign(campaign.id))).toMatchObject({ opens: 1, clicks: 1 });
    expect((await pool.query("SELECT count(*)::int AS n FROM email_events WHERE campaign_id=$1", [campaign.id])).rows[0].n).toBe(3);
    await pool.query("DELETE FROM email_events WHERE campaign_id=$1", [campaign.id]);
  });

  it("stores domain verification state and parses the DNS records back", async () => {
    const domain = await store.createDomain(`a.${tag}.example.com`);
    expect(domain).toMatchObject({ status: "pending", dnsRecords: [], providerRef: null });
    const records = [{ type: "CNAME" as const, name: "x", value: "y", purpose: "DKIM" as const, status: "pending" as const }];
    const updated = await store.updateDomainVerification(domain.id, { status: "verified", dnsRecords: records, providerRef: "77", lastVerifiedAt: new Date().toISOString() });
    expect(updated).toMatchObject({ status: "verified", dnsRecords: records, providerRef: "77" });
    expect(updated?.lastVerifiedAt).toBeTruthy();
    expect((await store.getDomain(domain.id))?.dnsRecords).toEqual(records);
    expect((await store.getDashboardData()).domains.find((d) => d.id === domain.id)?.dnsRecords).toEqual(records);
  });

  it("increments send-job counters atomically", async () => {
    const campaign = await store.createCampaign({ name: `${tag}-job`, subject: "s" });
    const job = await store.createSendJob({ campaignId: campaign.id, workspaceId: 1, total: 100 });
    await Promise.all(Array.from({ length: 20 }, () => store.incrementSendJob(job.id, { sent: 1, failed: 0, suppressed: 0, skipped: 0 })));
    expect(await store.getSendJob(job.id)).toMatchObject({ sent: 20 });
    await pool.query("DELETE FROM send_jobs WHERE id=$1", [job.id]);
  });

  it("purges old send_log rows only", async () => {
    const campaign = await store.createCampaign({ name: `${tag}-purge`, subject: "s" });
    const job = await store.createSendJob({ campaignId: campaign.id, workspaceId: 1, total: 2 });
    await pool.query("INSERT INTO send_log (campaign_id, contact_id, job_id, email, status, created_at) VALUES ($1,1,$2,'o@x.com','sent', now() - interval '100 days'), ($1,2,$2,'n@x.com','sent', now())", [campaign.id, job.id]);
    expect(await store.purgeOldSendLogs(90)).toBeGreaterThanOrEqual(1);
    expect((await pool.query("SELECT email FROM send_log WHERE job_id=$1", [job.id])).rows.map((r) => r.email)).toEqual(["n@x.com"]);
    await pool.query("DELETE FROM send_log WHERE job_id=$1", [job.id]);
    await pool.query("DELETE FROM send_jobs WHERE id=$1", [job.id]);
  });

  it("saves and clears per-campaign sender fields", async () => {
    const created = await store.createCampaign({ name: `${tag}-fields`, subject: "s", description: "d", fromName: "Ana", replyTo: "a@b.com", tracking: "never" });
    expect(created).toMatchObject({ description: "d", fromName: "Ana", replyTo: "a@b.com", tracking: "never" });
    const cleared = await store.updateCampaign(created.id, { fromName: "", replyTo: "", tracking: "project" });
    expect(cleared).toMatchObject({ fromName: null, replyTo: null, tracking: "project" });
  });
});
