import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStore } from "@/lib/storage";
import { POST } from "@/app/api/contacts/route";
import { asStore, jsonRequest, makeStore, uniqueViolation } from "./helpers";

vi.mock("@/lib/storage", () => ({ getStore: vi.fn() }));

const store = makeStore();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStore).mockResolvedValue(asStore(store));
});

const contact = { id: 1, email: "ava@example.com", firstName: "Ava", lastName: "Wilson", status: "subscribed", segment: "VIP", createdAt: "", lastActiveAt: "" };

describe("POST /api/contacts", () => {
  it("creates a contact and normalizes the email", async () => {
    store.createContact.mockResolvedValue(contact);
    const response = await POST(jsonRequest("/api/contacts", { email: "  AVA@Example.COM ", firstName: " Ava ", lastName: "Wilson", segment: "VIP" }));
    expect(response.status).toBe(201);
    expect(store.createContact).toHaveBeenCalledWith({ email: "ava@example.com", firstName: "Ava", lastName: "Wilson", segment: "VIP" });
  });

  it("defaults the segment when it is missing", async () => {
    store.createContact.mockResolvedValue(contact);
    await POST(jsonRequest("/api/contacts", { email: "a@b.com", firstName: "Ava" }));
    expect(store.createContact).toHaveBeenCalledWith({ email: "a@b.com", firstName: "Ava", lastName: "", segment: "Newsletter" });
  });

  it.each([
    ["missing email", { firstName: "Ava" }],
    ["missing firstName", { email: "a@b.com" }],
    ["array email", { email: ["a@b.com"], firstName: "Ava" }],
    ["object firstName", { email: "a@b.com", firstName: { name: "Ava" } }],
    ["number firstName", { email: "a@b.com", firstName: 42 }],
    ["invalid email", { email: "a@.b", firstName: "Ava" }],
    ["blank firstName", { email: "a@b.com", firstName: "   " }],
    ["firstName over 100 chars", { email: "a@b.com", firstName: "a".repeat(101) }],
    ["segment over 50 chars", { email: "a@b.com", firstName: "Ava", segment: "s".repeat(51) }],
  ])("returns 400 for $name", async (_name, body) => {
    const response = await POST(jsonRequest("/api/contacts", body));
    expect(response.status).toBe(400);
    expect(store.createContact).not.toHaveBeenCalled();
  });

  it("returns 409 when the email already exists", async () => {
    store.createContact.mockRejectedValue(uniqueViolation());
    expect((await POST(jsonRequest("/api/contacts", { email: "a@b.com", firstName: "Ava" }))).status).toBe(409);
  });

  it("returns 409 on a D1-shaped unique violation too", async () => {
    store.createContact.mockRejectedValue(new Error("UNIQUE constraint failed: contacts.email"));
    expect((await POST(jsonRequest("/api/contacts", { email: "a@b.com", firstName: "Ava" }))).status).toBe(409);
  });

  it("returns 500 for other database failures", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    store.createContact.mockRejectedValue(new Error("connection refused"));
    expect((await POST(jsonRequest("/api/contacts", { email: "a@b.com", firstName: "Ava" }))).status).toBe(500);
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("returns 400 for malformed JSON instead of throwing", async () => {
    const response = await POST(jsonRequest("/api/contacts", "{not-json"));
    expect(response.status).toBe(400);
    expect(store.createContact).not.toHaveBeenCalled();
  });

  it("returns 400 for a JSON array body", async () => {
    expect((await POST(jsonRequest("/api/contacts", [{ email: "a@b.com", firstName: "Ava" }]))).status).toBe(400);
  });
});
