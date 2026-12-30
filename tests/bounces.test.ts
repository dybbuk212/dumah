import { describe, expect, it, vi } from "vitest";
import { applyBounce, classifySendError, contactStatusForSuppression } from "@/lib/hygiene/bounces";
import { makeStore } from "./helpers";
import type { WorkspaceStore } from "@/lib/storage/types";

describe("classifySendError", () => {
  it.each([
    "550 5.1.1 user unknown",
    "553 Recipient address rejected",
    "5.7.1 mailbox not found",
    "Postmark 422: invalid recipient",
  ])("treats %j as the recipient's fault (hard)", (message) => expect(classifySendError(message)).toBe("hard"));

  it.each(["452 4.2.2 mailbox full", "421 try later", "4.7.0 over quota", "Mailbox is full"])(
    "treats %j as temporary (soft)",
    (message) => expect(classifySendError(message)).toBe("soft"),
  );

  // These used to match the old regex and would have suppressed real people.
  it.each([
    "SES 503: Service Unavailable",
    "SES 400: Configuration set does not exist",
    "request id 1798603550123 failed",
    "Resend 401: invalid api key",
    "fetch failed",
    "The domain identity does not exist",
  ])("never blames the recipient for %j", (message) => expect(classifySendError(message)).toBe("other"));
});

describe("contactStatusForSuppression", () => {
  it("maps permanent reasons to contact statuses", () => {
    expect(contactStatusForSuppression("unsubscribe", false)).toBe("unsubscribed");
    expect(contactStatusForSuppression("hard_bounce", false)).toBe("bounced");
    expect(contactStatusForSuppression("complaint", false)).toBe("complained");
    expect(contactStatusForSuppression("manual", false)).toBeNull();
  });
  it("leaves the contact alone for a temporary suppression", () => {
    expect(contactStatusForSuppression("hard_bounce", true)).toBeNull();
  });
});

function store() {
  const stub = makeStore();
  stub.recordBounceEvent.mockResolvedValue(undefined);
  stub.suppress.mockResolvedValue(true);
  return stub;
}
const asStore = (stub: ReturnType<typeof store>) => stub as unknown as WorkspaceStore;

describe("applyBounce", () => {
  it("logs the event before acting on it", async () => {
    const stub = store();
    const order: string[] = [];
    stub.recordBounceEvent.mockImplementation(async () => void order.push("log"));
    stub.suppress.mockImplementation(async () => void order.push("suppress") as never);

    await applyBounce(asStore(stub), { provider: "ses", email: "A@B.com", eventType: "bounce", bounceType: "permanent" });
    expect(order).toEqual(["log", "suppress"]);
    expect(stub.recordBounceEvent).toHaveBeenCalledWith(expect.objectContaining({ email: "a@b.com" }));
  });

  it("suppresses permanently on a hard bounce", async () => {
    const stub = store();
    expect(await applyBounce(asStore(stub), { provider: "ses", email: "a@b.com", eventType: "bounce", bounceType: "permanent" })).toBe("suppressed");
    expect(stub.suppress).toHaveBeenCalledWith(expect.objectContaining({ reason: "hard_bounce" }));
    expect(stub.suppress.mock.calls[0][0].expiresAt).toBeUndefined();
  });

  it("suppresses permanently on a complaint", async () => {
    const stub = store();
    await applyBounce(asStore(stub), { provider: "postmark", email: "a@b.com", eventType: "complaint" });
    expect(stub.suppress).toHaveBeenCalledWith(expect.objectContaining({ reason: "complaint" }));
  });

  it("counts soft bounces until the third, then suppresses for 30 days", async () => {
    const stub = store();
    const now = new Date("2026-06-01T00:00:00Z");
    stub.recordSoftBounce.mockResolvedValueOnce(1).mockResolvedValueOnce(2).mockResolvedValueOnce(3);
    const event = { provider: "ses", email: "a@b.com", eventType: "bounce" as const, bounceType: "transient" as const };

    expect(await applyBounce(asStore(stub), event, now)).toBe("soft_counted");
    expect(await applyBounce(asStore(stub), event, now)).toBe("soft_counted");
    expect(stub.suppress).not.toHaveBeenCalled();

    expect(await applyBounce(asStore(stub), event, now)).toBe("soft_suppressed");
    expect(stub.suppress).toHaveBeenCalledWith(expect.objectContaining({ expiresAt: "2026-07-01T00:00:00.000Z", detail: "3 soft bounces within 30 days" }));
  });

  it("only logs an undetermined bounce", async () => {
    const stub = store();
    expect(await applyBounce(asStore(stub), { provider: "ses", email: "a@b.com", eventType: "bounce", bounceType: "undetermined" })).toBe("logged");
    expect(stub.suppress).not.toHaveBeenCalled();
    expect(stub.recordSoftBounce).not.toHaveBeenCalled();
  });
});
void vi;
