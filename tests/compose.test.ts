import { describe, expect, it } from "vitest";
import { composeLogical, type ComposeInput } from "@/lib/mail/compose";
import type { Campaign, Contact, Domain, WorkspaceSettings } from "@/lib/types";

const campaign = { id: 4, name: "Launch", subject: "Hello", status: "draft", audience: "All subscribers", recipients: 0, delivered: 0, opens: 0, clicks: 0, content: '<p>Hi <a href="https://shop.example.com">shop</a></p>', sentAt: null, createdAt: "", updatedAt: "" } as Campaign;
const contact = { id: 9, email: "ana@example.org", firstName: "Ana", lastName: "", status: "subscribed", segment: "News", createdAt: "", lastActiveAt: "" } as Contact;
const settings = { id: 1, fromName: "Dumah", fromEmail: "hello@mail.example.com", replyTo: "reply@example.com" } as WorkspaceSettings;
const domain = { id: 1, domain: "mail.example.com", status: "verified" } as Domain;
const input: ComposeInput = { campaign, contact, settings, domain, workspaceId: "1", unsubscribeToken: "tok", baseUrl: "https://app.example.com" };

describe("composeLogical", () => {
  it("builds unsubscribe links on the configured origin, never a hardcoded host", async () => {
    const message = await composeLogical(input);
    expect(message.meta.unsubscribeUrl).toBe("https://app.example.com/api/unsubscribe?t=tok");
    expect(message.headers["List-Unsubscribe"]).toBe("<https://app.example.com/api/unsubscribe?t=tok>");
    expect(JSON.stringify(message)).not.toContain("dumah.io");
  });

  it("does not advertise a mailto unsubscribe nobody reads", async () => {
    expect((await composeLogical(input)).headers["List-Unsubscribe"]).not.toContain("mailto");
  });

  it("refuses to build links without a base URL", async () => {
    await expect(composeLogical({ ...input, baseUrl: "  " })).rejects.toThrow(/APP_BASE_URL/);
  });

  it("tracks the html but keeps the plain-text part clean", async () => {
    const message = await composeLogical({ ...input, tracking: { secret: "s".repeat(32), opens: true, clicks: true } });
    expect(message.html).toContain("/api/track/click/");
    expect(message.html).toContain("/api/track/open/");
    expect(message.text).not.toContain("/api/track/");
  });

  it("uses a campaign's own sender name and reply-to instead of the workspace's", async () => {
    const message = await composeLogical({ ...input, campaign: { ...campaign, fromName: "Ana from Shop", replyTo: "ana@shop.example.com" } });
    expect(message.fromName).toBe("Ana from Shop");
    expect(message.replyTo).toBe("ana@shop.example.com");
    expect(message.fromAddress).toBe("hello@mail.example.com");
  });

  it("falls back to the workspace sender when the campaign has no override", async () => {
    const message = await composeLogical({ ...input, campaign: { ...campaign, fromName: null, replyTo: null } });
    expect(message.fromName).toBe("Dumah");
    expect(message.replyTo).toBe("reply@example.com");
  });

  it("leaves the html untouched when tracking is off", async () => {
    expect((await composeLogical(input)).html).toBe(campaign.content);
  });
});
