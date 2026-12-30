export type SharmotaCheckResult = {
  email: string;
  valid: boolean;
  score: number;
  reason?: "syntax" | "no-mx" | "typo" | "disposable" | "role" | "hard-bounce";
  suggestion?: string;
  provider?: string;
  mx?: string[];
};

export type SharmotaBatchResponse = { results: SharmotaCheckResult[]; cacheHits: number; cacheMisses: number };

const BATCH_SIZE = 200;

export async function checkAddressesWithSharmota(emails: string[]): Promise<SharmotaBatchResponse> {
  const url = process.env.SHARMOTA_API_URL;
  if (!url) throw new Error("SHARMOTA_API_URL not configured");
  const timeout = Number(process.env.SHARMOTA_TIMEOUT_MS ?? "8000");
  const results: SharmotaCheckResult[] = [];
  let cacheHits = 0;
  let cacheMisses = 0;
  for (let i = 0; i < emails.length; i += BATCH_SIZE) {
    const batch = emails.slice(i, i + BATCH_SIZE);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(`${url.replace(/\/$/, "")}/api/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.SHARMOTA_TOKEN ? { Authorization: `Bearer ${process.env.SHARMOTA_TOKEN}` } : {}),
        },
        body: JSON.stringify({ emails: batch, mode: process.env.SHARMOTA_MODE ?? "A" }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Sharmota ${res.status}`);
      const json = (await res.json()) as Partial<SharmotaBatchResponse>;
      results.push(...(json.results ?? []));
      cacheHits += json.cacheHits ?? 0;
      cacheMisses += json.cacheMisses ?? 0;
    } finally {
      clearTimeout(timer);
    }
  }
  return { results, cacheHits, cacheMisses };
}

export function isSuppressible(result: SharmotaCheckResult): boolean {
  return !result.valid || result.reason === "hard-bounce" || result.reason === "disposable" || result.reason === "typo";
}

export function isWarnOnly(result: SharmotaCheckResult): boolean {
  return result.reason === "role";
}
