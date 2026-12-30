import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStore } from "@/lib/storage";
import { GET } from "@/app/api/health/route";
import { asStore, makeStore } from "./helpers";

vi.mock("@/lib/storage", () => ({ getStore: vi.fn() }));

const store = makeStore();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getStore).mockResolvedValue(asStore(store));
});

describe("GET /api/health", () => {
  it("reports ok when the store answers", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(store.ping).toHaveBeenCalled();
  });

  it("reports a failure when the store cannot be reached", async () => {
    store.ping.mockRejectedValue(new Error("down"));
    const response = await GET();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false });
  });
});
