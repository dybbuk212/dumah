export type SpamScoreResult = { score: number; rules: string[] };

export async function scoreWithRspamd(mime: Buffer): Promise<SpamScoreResult> {
  const url = process.env.RSPAMD_URL;
  if (!url) throw new Error("RSPAMD_URL not set");
  const res = await fetch(`${url.replace(/\/$/, "")}/checkv2`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Uint8Array(mime),
  });
  if (!res.ok) throw new Error(`rspamd ${res.status}`);
  const json = (await res.json()) as {
    score?: number;
    default_score?: number;
    symbols?: Record<string, { score: number }>;
  };
  const score = json.score ?? json.default_score ?? 0;
  const rules = Object.entries(json.symbols ?? {})
    .filter(([, value]) => value.score > 0)
    .map(([key, value]) => `${key}(${value.score})`);
  return { score, rules };
}
