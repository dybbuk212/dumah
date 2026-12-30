import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStore } from "@/lib/storage";
import { GET } from "@/app/api/data/route";
import type { DashboardData } from "@/lib/types";
import { asStore, makeStore } from "./helpers";

vi.mock("@/lib/storage", () => ({ getStore: vi.fn() }));

const store = makeStore();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStore).mockResolvedValue(asStore(store));
});

const sample = (): DashboardData => ({
  campaigns: [{ id: 1, name: "n", subject: "s", status: "draft", audience: "a", recipients: 0, delivered: 0, opens: 0, clicks: 0, content: "", description: "", fromName: null, replyTo: null, tracking: "project", sentAt: null, createdAt: "", updatedAt: "" }],
  contacts: [],
  workflows: [],
  templates: [],
  activities: [],
  metrics: [],
  settings: { id: 1, workspaceName: "DUMAH", fromName: "", fromEmail: "", replyTo: "", timezone: "", domain: "", plan: "", monthlyLimit: 0, publicKey: null, emailTracking: "enabled", customerLanguage: "English (US)", defaultRelayId: null, routing: [] },
  segments: [],
  apiKeys: [],
  teamMembers: [],
  domains: [],
  relays: [],
  suppressions: [],
  suppressionCounts: { hardBounce: 0, complaint: 0, sharmotaInvalid: 0 },
});

const COLLECTIONS = ["campaigns", "contacts", "workflows", "templates", "activities", "metrics", "segments", "apiKeys", "teamMembers", "domains", "relays", "suppressions"] as const;

describe("GET /api/data", () => {
  it("returns every collection the UI reads", async () => {
    store.getDashboardData.mockResolvedValue(sample());
    const response = await GET();
    expect(response.status).toBe(200);
    const payload = (await response.json()) as Record<string, unknown>;
    for (const key of COLLECTIONS) expect(payload, key).toHaveProperty(key);
    expect(payload.settings).toBeTypeOf("object");
  });

  it("types every collection as an array", async () => {
    store.getDashboardData.mockResolvedValue(sample());
    const payload = (await (await GET()).json()) as Record<string, unknown>;
    for (const key of COLLECTIONS) expect(Array.isArray(payload[key]), key).toBe(true);
  });

  it("does not assume a seeded row count", async () => {
    const empty = sample();
    empty.campaigns = [];
    empty.contacts = [];
    store.getDashboardData.mockResolvedValue(empty);
    const payload = (await (await GET()).json()) as { campaigns: unknown[]; contacts: unknown[] };
    expect(payload.campaigns).toHaveLength(0);
    expect(payload.contacts).toHaveLength(0);
  });

  it("returns 500 rather than throwing when the store fails", async () => {
    store.getDashboardData.mockRejectedValue(new Error("down"));
    expect((await GET()).status).toBe(500);
  });
});
