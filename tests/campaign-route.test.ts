import { beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH } from "@/app/api/campaigns/[id]/route";
import { POST } from "@/app/api/campaigns/route";
import { getStore } from "@/lib/storage";
import { asStore, jsonRequest, makeStore } from "./helpers";

vi.mock("@/lib/storage", () => ({ getStore: vi.fn() }));
const store = makeStore();
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStore).mockResolvedValue(asStore(store));
  store.createCampaign.mockResolvedValue({ id: 1 });
  store.updateCampaign.mockResolvedValue({ id: 1 });
});
const base = { name: "n", subject: "s", content: "<p>x</p>" };
const ctx = { params: Promise.resolve({ id: "1" }) };

describe("POST /api/campaigns", () => {
  it("saves description, sender, reply-to and tracking, and never lets a client choose the status", async () => {
    await POST(jsonRequest("/api/campaigns", { ...base, status: "sent", description: " Q3 ", fromName: "Ana", replyTo: "ANA@Shop.com", tracking: "never" }));
    expect(store.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ description: "Q3", fromName: "Ana", replyTo: "ana@shop.com", tracking: "never", status: "draft" }));
  });

  it("defaults tracking to the workspace setting", async () => {
    await POST(jsonRequest("/api/campaigns", base));
    expect(store.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ tracking: "project", fromName: null, replyTo: null }));
  });

  it("rejects an invalid reply-to address", async () => {
    expect((await POST(jsonRequest("/api/campaigns", { ...base, replyTo: "not-an-email" }))).status).toBe(400);
    expect(store.createCampaign).not.toHaveBeenCalled();
  });

  it("does not coerce an array into a sender name", async () => {
    await POST(jsonRequest("/api/campaigns", { ...base, fromName: ["Ana"] }));
    expect(store.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ fromName: null }));
  });

  it("ignores an unknown tracking value", async () => {
    await POST(jsonRequest("/api/campaigns", { ...base, tracking: "everything" }));
    expect(store.createCampaign).toHaveBeenCalledWith(expect.objectContaining({ tracking: "project" }));
  });
});

describe("PATCH /api/campaigns/:id", () => {
  it("lets an empty sender name clear the override", async () => {
    await PATCH(jsonRequest("/api/campaigns/1", { fromName: "", replyTo: "" }, "PATCH"), ctx);
    expect(store.updateCampaign).toHaveBeenCalledWith(1, expect.objectContaining({ fromName: "", replyTo: "" }));
  });

  it("rejects an invalid reply-to", async () => {
    expect((await PATCH(jsonRequest("/api/campaigns/1", { replyTo: "nope" }, "PATCH"), ctx)).status).toBe(400);
    expect(store.updateCampaign).not.toHaveBeenCalled();
  });

  it("still cannot mark a campaign sent", async () => {
    await PATCH(jsonRequest("/api/campaigns/1", { status: "sent", delivered: 999, subject: "ok" }, "PATCH"), ctx);
    const input = store.updateCampaign.mock.calls[0][1] as Record<string, unknown>;
    expect(input.status).toBeUndefined();
  });
});
