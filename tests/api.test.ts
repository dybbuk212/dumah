import { beforeEach, describe, expect, it, vi } from "vitest";

const storeMock = {
  ping: vi.fn(),
  getDashboardData: vi.fn(),
  createContact: vi.fn(),
  inviteTeamMember: vi.fn(),
};

vi.mock("@/db", () => ({ db: { execute: vi.fn().mockResolvedValue(undefined) } }));
vi.mock("@/lib/storage", () => ({ getStore: vi.fn(async () => storeMock) }));

import { GET as healthGET } from "@/app/api/health/route";
import { GET as dataGET } from "@/app/api/data/route";
import { POST as contactPOST } from "@/app/api/contacts/route";
import { POST as teamPOST } from "@/app/api/team/route";

const fixtureData = {
  campaigns: [],
  contacts: [],
  workflows: [],
  templates: [],
  activities: [],
  metrics: [],
  settings: { id: 1, workspaceName: "DUMAH", fromName: "Dumah", fromEmail: "", replyTo: "", timezone: "UTC", domain: "", plan: "Self-hosted", monthlyLimit: 250000, publicKey: "pk_x", emailTracking: "enabled", customerLanguage: "English (US)", defaultRelayId: null, routing: [] },
  segments: [],
  apiKeys: [],
  teamMembers: [],
  domains: [],
  relays: [],
  suppressions: [],
  suppressionCounts: { hardBounce: 0, complaint: 0, sharmotaInvalid: 0 },
};

function post(path: string, payload: unknown) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  storeMock.getDashboardData.mockResolvedValue(fixtureData);
  storeMock.createContact.mockImplementation(async (input) => ({ id: 1, ...input, status: "subscribed", createdAt: new Date().toISOString(), lastActiveAt: new Date().toISOString() }));
  storeMock.inviteTeamMember.mockImplementation(async (email, role) => ({ id: 1, name: "X", email, role, status: "invited", createdAt: new Date().toISOString() }));
});

describe("GET /api/health", () => {
  it("returns ok", async () => {
    const response = await healthGET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});

describe("GET /api/data", () => {
  it("returns the DashboardData shape", async () => {
    const response = await dataGET();
    expect(response.status).toBe(200);
    const data = await response.json();
    for (const key of ["campaigns", "contacts", "workflows", "templates", "activities", "metrics", "settings", "segments", "apiKeys", "teamMembers", "domains", "relays", "suppressions", "suppressionCounts"]) {
      expect(data).toHaveProperty(key);
    }
    expect(Array.isArray(data.campaigns)).toBe(true);
    expect(data.settings.workspaceName).toBe("DUMAH");
  });
});

describe("POST /api/contacts", () => {
  it("creates a contact with a valid body", async () => {
    const response = await contactPOST(post("/api/contacts", { email: "ava@example.com", firstName: "Ava" }));
    expect(response.status).toBe(201);
    expect(storeMock.createContact).toHaveBeenCalledWith(expect.objectContaining({ email: "ava@example.com", firstName: "Ava", segment: "Newsletter" }));
  });

  it("rejects a missing email with 400", async () => {
    const response = await contactPOST(post("/api/contacts", { firstName: "Ava" }));
    expect(response.status).toBe(400);
    expect(storeMock.createContact).not.toHaveBeenCalled();
  });

  it("rejects a non-string (array) email instead of coercing it", async () => {
    const response = await contactPOST(post("/api/contacts", { email: ["ava@example.com"], firstName: "Ava" }));
    expect(response.status).toBe(400);
    expect(storeMock.createContact).not.toHaveBeenCalled();
  });

  it("rejects an unknown segment", async () => {
    const response = await contactPOST(post("/api/contacts", { email: "ava@example.com", firstName: "Ava", segment: "Everything" }));
    expect(response.status).toBe(400);
  });

  it("rejects an over-long first name", async () => {
    const response = await contactPOST(post("/api/contacts", { email: "ava@example.com", firstName: "x".repeat(101) }));
    expect(response.status).toBe(400);
  });

  it("returns 409 on duplicate email (Postgres code)", async () => {
    storeMock.createContact.mockRejectedValue(Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" }));
    const response = await contactPOST(post("/api/contacts", { email: "ava@example.com", firstName: "Ava" }));
    expect(response.status).toBe(409);
  });

  it("returns 409 on duplicate email (D1 message)", async () => {
    storeMock.createContact.mockRejectedValue(new Error("UNIQUE constraint failed: contacts.email"));
    const response = await contactPOST(post("/api/contacts", { email: "ava@example.com", firstName: "Ava" }));
    expect(response.status).toBe(409);
  });

  it("returns 400 on malformed JSON, not 500", async () => {
    const response = await contactPOST(post("/api/contacts", "{not json"));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/Invalid JSON/);
  });
});

describe("POST /api/team", () => {
  it("invites with a valid role", async () => {
    const response = await teamPOST(post("/api/team", { email: "sam@example.com", role: "Admin" }));
    expect(response.status).toBe(201);
    expect(storeMock.inviteTeamMember).toHaveBeenCalledWith("sam@example.com", "Admin");
  });

  it("falls back to Member for a bad role", async () => {
    const response = await teamPOST(post("/api/team", { email: "sam@example.com", role: "Superuser" }));
    expect(response.status).toBe(201);
    expect(storeMock.inviteTeamMember).toHaveBeenCalledWith("sam@example.com", "Member");
  });

  it("rejects a non-string email", async () => {
    const response = await teamPOST(post("/api/team", { email: { bad: true } }));
    expect(response.status).toBe(400);
    expect(storeMock.inviteTeamMember).not.toHaveBeenCalled();
  });

  it("returns 409 when the member already exists", async () => {
    storeMock.inviteTeamMember.mockRejectedValue(Object.assign(new Error("team member exists"), { code: "23505" }));
    const response = await teamPOST(post("/api/team", { email: "sam@example.com" }));
    expect(response.status).toBe(409);
  });

  it("returns 400 on malformed JSON", async () => {
    const response = await teamPOST(post("/api/team", "nope"));
    expect(response.status).toBe(400);
  });
});
