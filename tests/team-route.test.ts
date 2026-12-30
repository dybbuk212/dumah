import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStore } from "@/lib/storage";
import { POST } from "@/app/api/team/route";
import { asStore, jsonRequest, makeStore, uniqueViolation } from "./helpers";

vi.mock("@/lib/storage", () => ({ getStore: vi.fn() }));

const store = makeStore();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStore).mockResolvedValue(asStore(store));
});

describe("POST /api/team", () => {
  it("invites a member with a valid role", async () => {
    store.inviteTeamMember.mockResolvedValue({ id: 1, name: "Sam", email: "sam@example.com", role: "Admin", status: "invited", createdAt: "" });
    const response = await POST(jsonRequest("/api/team", { email: "SAM@Example.com", role: "Admin" }));
    expect(response.status).toBe(201);
    expect(store.inviteTeamMember).toHaveBeenCalledWith("sam@example.com", "Admin");
  });

  it("falls back to Member for an unknown role", async () => {
    store.inviteTeamMember.mockResolvedValue({ id: 1, name: "Sam", email: "sam@example.com", role: "Member", status: "invited", createdAt: "" });
    await POST(jsonRequest("/api/team", { email: "sam@example.com", role: "SupremeLeader" }));
    expect(store.inviteTeamMember).toHaveBeenCalledWith("sam@example.com", "Member");
  });

  it.each([
    ["invalid email", { email: "a@.b" }],
    ["array email", { email: ["sam@example.com"] }],
    ["missing email", {}],
    ["hostile length", { email: `a@${"b".repeat(5000)}.com` }],
  ])("returns 400 for $name", async (_name, body) => {
    const response = await POST(jsonRequest("/api/team", body));
    expect(response.status).toBe(400);
    expect(store.inviteTeamMember).not.toHaveBeenCalled();
  });

  it("returns 409 on a duplicate invite", async () => {
    store.inviteTeamMember.mockRejectedValue(uniqueViolation());
    expect((await POST(jsonRequest("/api/team", { email: "sam@example.com" }))).status).toBe(409);
  });

  it("returns 400 for malformed JSON", async () => {
    expect((await POST(jsonRequest("/api/team", "nope"))).status).toBe(400);
  });
});
