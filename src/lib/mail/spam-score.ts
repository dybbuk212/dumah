export type SpamScoreResult = { score: number; rules: string[] };

/** Scores a raw MIME message against a rspamd /checkv2 endpoint. */
export async function scoreWithRspamd(mime: Buffer, url: string): Promise<SpamScoreResult> {
  if (!url) throw new Error("RSPAMD_URL not set");
  const response = await fetch(`${url.replace(/\/$/, "")}/checkv2`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Uint8Array(mime),
  });
  if (!response.ok) throw new Error(`rspamd ${response.status}`);

  const json = (await response.json()) as {
    score?: number;
    default_score?: number;
    symbols?: Record<string, { score: number }>;
  };
  const score = json.score ?? json.default_score ?? 0;
  const rules = Object.entries(json.symbols ?? {})
    .filter(([, value]) => value.score > 0)
    .map(([name, value]) => `${name}(${value.score})`);
  return { score, rules };
}
