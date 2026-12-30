import { vi } from "vitest";
import type { WorkspaceStore } from "@/lib/storage/types";

/**
 * Builds a store stub. Each test overrides only the methods it cares about;
 * the rest throw so an unexpected call fails loudly instead of silently.
 *
 * Method results are typed loosely on purpose: a stub whose methods are typed
 * as the real signatures loses the .mockResolvedValue / .mockRejectedValue API.
 */
export function makeStore() {
  const boom = (name: string) =>
    vi.fn(async (): Promise<unknown> => {
      throw new Error(`${name} not stubbed`);
    });

  return {
    ping: vi.fn(async (): Promise<unknown> => undefined),
    getDashboardData: boom("getDashboardData"),
    createCampaign: boom("createCampaign"),
    updateCampaign: vi.fn(),
    deleteCampaign: vi.fn(),
    createContact: boom("createContact"),
    updateContact: vi.fn(),
    deleteContact: vi.fn(),
    createWorkflow: vi.fn(),
    updateWorkflow: vi.fn(),
    deleteWorkflow: vi.fn(),
    updateSettings: vi.fn(),
    createSegment: vi.fn(),
    deleteSegment: vi.fn(),
    createApiKey: vi.fn(),
    revokeApiKey: vi.fn(),
    rollPublicKey: vi.fn(),
    inviteTeamMember: boom("inviteTeamMember"),
    updateTeamMemberRole: vi.fn(),
    removeTeamMember: vi.fn(),
    createDomain: vi.fn(),
    verifyDomain: vi.fn(),
    deleteDomain: vi.fn(),
    resetProjectData: vi.fn(),
    deleteProject: vi.fn(),
    listRelays: vi.fn(),
    suppress: vi.fn(),
    filterSuppressed: vi.fn(),
    recordBounceEvent: vi.fn(),
    recordSoftBounce: vi.fn(),
    resetSoftBounce: vi.fn(),
    recordEmailEvent: vi.fn(),
    purgeOldSendLogs: vi.fn(),
    getDomain: vi.fn(),
    updateDomainVerification: vi.fn(),
    incrementSendJob: vi.fn(),
  };
}

export type StoreStub = ReturnType<typeof makeStore>;

/** The one place a stub is widened to the real contract, for getStore(). */
export const asStore = (stub: StoreStub) => stub as unknown as WorkspaceStore;

export const jsonRequest = (path: string, body: unknown, method = "POST") =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

export const uniqueViolation = () => Object.assign(new Error("duplicate key value"), { code: "23505" });
