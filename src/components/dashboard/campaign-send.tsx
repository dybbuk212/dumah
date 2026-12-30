"use client";

import { Check, Send, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Campaign } from "@/lib/types";
import { apiRequest } from "@/lib/client";
import { classNames } from "@/components/ui";

type Notify = (message: string, tone?: "success" | "error") => void;

type Progress = {
  jobId: number;
  status: string;
  total: number;
  enqueued: number;
  sent: number;
  failed: number;
  suppressed: number;
  skipped: number;
  percentComplete: number;
  startedAt: string | null;
  completedAt: string | null;
};

type Preflight = {
  totalAudience: number;
  alreadySuppressed: number;
  statusSkipped: number;
  checkedBySharmota: number;
  sharmotaSuppressed: number;
  clean: number;
};

/**
 * Send / progress / cancel / preflight controls for one campaign.
 * Polls the progress endpoint while a job is running.
 */
export function CampaignSendPanel({ campaign, notify, onChanged }: { campaign: Campaign; notify: Notify; onChanged: () => Promise<void> }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [preflight, setPreflight] = useState<Preflight | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);

  const stopPolling = () => {
    if (timer.current) {
      window.clearInterval(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => {
    if (campaign.status === "active") startPolling(campaign.id);
    return stopPolling;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign.id, campaign.status]);

  async function poll(campaignId: number) {
    try {
      const next = (await apiRequest(`/api/campaigns/${campaignId}/progress`)) as { progress: Progress | null };
      setProgress(next.progress);
      if (!next.progress || next.progress.status === "sent" || next.progress.status === "partial" || next.progress.status === "cancelled" || next.progress.status === "failed") {
        stopPolling();
        await onChanged();
      }
    } catch {
      stopPolling();
    }
  }

  function startPolling(campaignId: number) {
    stopPolling();
    void poll(campaignId);
    timer.current = window.setInterval(() => void poll(campaignId), 2500);
  }

  async function send() {
    setBusy(true);
    try {
      const result = (await apiRequest(`/api/campaigns/${campaign.id}/send`, { method: "POST" })) as { enqueued: number; total: number };
      notify(`Sending to ${result.enqueued} recipients.`);
      startPolling(campaign.id);
      await onChanged();
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      await apiRequest(`/api/campaigns/${campaign.id}/cancel`, { method: "POST" });
      notify("Send cancelled. In-flight messages will finish.");
      await poll(campaign.id);
      await onChanged();
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    setBusy(true);
    try {
      const result = (await apiRequest(`/api/campaigns/${campaign.id}/preflight`, { method: "POST" })) as Preflight;
      setPreflight(result);
      notify(`${result.clean} of ${result.totalAudience} recipients look deliverable.`);
    } catch (error) {
      notify((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const running = progress?.status === "sending" || progress?.status === "queued";
  const done = progress && !running;

  return (
    <div style={{ borderTop: "1px solid var(--border)", padding: "10px 14px", display: "flex", flexDirection: "column", gap: 9 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {campaign.status === "sent" ? (
          <span className="pill pill-sent"><Check size={11} />Sent</span>
        ) : campaign.status === "active" || running ? (
          <button className="btn btn-ghost btn-xs" disabled={busy} onClick={() => void cancel()}><X size={11} />Cancel send</button>
        ) : (
          <button className="btn btn-primary btn-xs" disabled={busy} onClick={() => void send()}><Send size={11} />{busy ? "Starting…" : "Send"}</button>
        )}
        <button className="text-link" style={{ fontSize: 10.5 }} disabled={busy} onClick={() => void check()}>
          <ShieldCheck size={12} />Check recipients
        </button>
        {progress && (
          <span className="row-muted" style={{ marginLeft: "auto", fontSize: 10 }}>
            {progress.sent}/{progress.total} sent{progress.failed > 0 ? ` · ${progress.failed} failed` : ""}{progress.suppressed > 0 ? ` · ${progress.suppressed} suppressed` : ""}
          </span>
        )}
      </div>

      {progress && (
        <div className="usage-bar" role="progressbar" aria-valuenow={progress.percentComplete} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progress.percentComplete}%` }} />
        </div>
      )}

      {preflight && (
        <p className="help" style={{ margin: 0 }}>
          {preflight.clean} deliverable · {preflight.alreadySuppressed} already suppressed · {preflight.statusSkipped} not subscribed
          {preflight.checkedBySharmota > 0 ? ` · ${preflight.sharmotaSuppressed} flagged by verification` : " · verification not configured"}
        </p>
      )}

      {done && progress.status === "partial" && <p className="help" style={{ margin: 0, color: "#e3c878" }}>Finished with some failures. Check Settings → Data for the log.</p>}
    </div>
  );
}
