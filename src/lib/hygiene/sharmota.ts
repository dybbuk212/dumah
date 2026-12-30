export type SharmotaCheckResult = {
  email: string;
  valid: boolean;
  score: number;
  reason?: "syntax" | "no-mx" | "typo" | "disposable" | "role" | "hard-bounce";
  suggestion?: string;
  provider?: string;
  mx?: string[];
};

export type SharmotaBatchResponse = {
  results: SharmotaCheckResult[];
  cacheHits: number;
  cacheMisses: number;
};

const BATCH_SIZE = 200;

export async function checkAddressesWithSharmota(
  emails: string[],
  config: { url: string; token?: string; mode?: string; timeoutMs?: number },
): Promise<SharmotaBatchResponse> {
  if (!config.url) throw new Error("SHARMOTA_API_URL not configured");
  const timeoutMs = config.timeoutMs ?? 8000;
  const results: SharmotaCheckResult[] = [];
  let cacheHits = 0;
  let cacheMisses = 0;

  for (let index = 0; index < emails.length; index += BATCH_SIZE) {
    const batch = emails.slice(index, index + BATCH_SIZE);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${config.url.replace(/\/$/, "")}/api/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(config.token ? { Authorization: `Bearer ${config.token}` } : {}),
        },
        body: JSON.stringify({ emails: batch, mode: config.mode ?? "A" }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Sharmota ${response.status}`);
      const json = (await response.json()) as Partial<SharmotaBatchResponse>;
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
