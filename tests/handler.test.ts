import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleSendQueue } from "@/lib/queue/handler";
import { processOne } from "@/lib/queue/process-message";

vi.mock("@/lib/queue/process-message", () => ({ createBatchCache: () => ({}), processOne: vi.fn() }));
let store: ReturnType<typeof makeStore>;
vi.mock("@/lib/storage", () => ({ getStore: vi.fn(async () => store) }));

type Job = { id: number; campaignId: number; total: number; status: string; sent: number; failed: number; suppressed: number; skipped: number };
const makeStore = (job: Job) => ({
  incrementSendJob: vi.fn(async (_id: number, delta: { sent: number; failed: number; suppressed: number; skipped: number }) => ({
    ...job, sent: job.sent + delta.sent, failed: job.failed + delta.failed, suppressed: job.suppressed + delta.suppressed, skipped: job.skipped + delta.skipped,
  })),
  updateSendJob: vi.fn(async () => null),
  updateCampaign: vi.fn(async () => null),
});
const job = (overrides: Partial<Job> = {}): Job => ({ id: 1, campaignId: 5, total: 2, status: "sending", sent: 0, failed: 0, suppressed: 0, skipped: 0, ...overrides });
const batchOf = (count: number) => ({
  messages: Array.from({ length: count }, (_, index) => ({ id: `m${index}`, attempts: 1, body: { jobId: 1 }, ack: vi.fn(), retry: vi.fn() })),
});
const run = (batch: ReturnType<typeof batchOf>) => handleSendQueue(batch as never, {} as never);

beforeEach(() => vi.clearAllMocks());

describe("handleSendQueue — finishing a job", () => {
  it("marks the job sent and the campaign sent when everything was delivered", async () => {
    store = makeStore(job());
    vi.mocked(processOne).mockResolvedValue({ outcome: "sent", jobId: 1 });
    await run(batchOf(2));
    expect(store.updateSendJob).toHaveBeenCalledWith(1, expect.objectContaining({ status: "sent" }));
    expect(store.updateCampaign).toHaveBeenCalledWith(5, { status: "sent" });
  });

  it("does not call a campaign sent when nothing was delivered", async () => {
    store = makeStore(job());
    vi.mocked(processOne).mockResolvedValue({ outcome: "skipped", jobId: 1 });
    await run(batchOf(2));
    expect(store.updateSendJob).toHaveBeenCalledWith(1, expect.objectContaining({ status: "failed" }));
    expect(store.updateCampaign).toHaveBeenCalledWith(5, { status: "draft" });
  });

  it("reports a partial send when some messages failed", async () => {
    store = makeStore(job({ sent: 1 }));
    vi.mocked(processOne).mockResolvedValue({ outcome: "failed", jobId: 1 });
    await run(batchOf(1));
    expect(store.updateSendJob).toHaveBeenCalledWith(1, expect.objectContaining({ status: "partial" }));
    expect(store.updateCampaign).toHaveBeenCalledWith(5, { status: "sent" });
  });

  it("leaves the job running until every recipient has reported", async () => {
    store = makeStore(job({ total: 10 }));
    vi.mocked(processOne).mockResolvedValue({ outcome: "sent", jobId: 1 });
    await run(batchOf(2));
    expect(store.updateSendJob).not.toHaveBeenCalled();
    expect(store.updateCampaign).not.toHaveBeenCalled();
  });

  it("keeps a cancelled job cancelled while in-flight messages finish", async () => {
    store = makeStore(job({ status: "cancelled" }));
    vi.mocked(processOne).mockResolvedValue({ outcome: "skipped", jobId: 1 });
    await run(batchOf(2));
    expect(store.updateSendJob).not.toHaveBeenCalled();
    expect(store.updateCampaign).not.toHaveBeenCalled();
  });

  it("adds counters atomically and ignores duplicates", async () => {
    store = makeStore(job({ total: 10 }));
    vi.mocked(processOne).mockResolvedValueOnce({ outcome: "sent", jobId: 1 }).mockResolvedValueOnce({ outcome: "duplicate", jobId: 1 });
    await run(batchOf(2));
    expect(store.incrementSendJob).toHaveBeenCalledTimes(1);
    expect(store.incrementSendJob).toHaveBeenCalledWith(1, { sent: 1, failed: 0, suppressed: 0, skipped: 0 });
  });
});

describe("handleSendQueue — errors", () => {
  it("retries a message whose processing threw, and acks the rest", async () => {
    store = makeStore(job({ total: 10 }));
    vi.mocked(processOne).mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce({ outcome: "sent", jobId: 1 });
    const batch = batchOf(2);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await run(batch);
    expect(batch.messages[0].retry).toHaveBeenCalled();
    expect(batch.messages[0].ack).not.toHaveBeenCalled();
    expect(batch.messages[1].ack).toHaveBeenCalled();
    expect(batch.messages[0].retry).toHaveBeenCalledWith({ delaySeconds: 15 });
  });

  it("backs off longer on each retry", async () => {
    store = makeStore(job({ total: 10 }));
    vi.mocked(processOne).mockRejectedValue(new Error("503"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const batch = batchOf(1);
    batch.messages[0].attempts = 3;
    await run(batch);
    expect(batch.messages[0].retry).toHaveBeenCalledWith({ delaySeconds: 60 });
  });

  it("counts a recipient as failed once retries run out, so the job can finish", async () => {
    store = makeStore(job({ total: 1 }));
    vi.mocked(processOne).mockRejectedValue(new Error("452 mailbox full"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const batch = batchOf(1);
    batch.messages[0].attempts = 4;
    await run(batch);
    expect(batch.messages[0].retry).not.toHaveBeenCalled();
    expect(batch.messages[0].ack).toHaveBeenCalled();
    expect(store.incrementSendJob).toHaveBeenCalledWith(1, { sent: 0, failed: 1, suppressed: 0, skipped: 0 });
    expect(store.updateSendJob).toHaveBeenCalledWith(1, expect.objectContaining({ status: "failed" }));
  });
});
