import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Reads a variable or secret on Node.js and on Cloudflare Workers. */
export function readEnv(name: string): string | undefined {
  const fromProcess = process.env[name];
  if (fromProcess) return fromProcess;
  try {
    const value = (getCloudflareContext().env as unknown as Record<string, unknown>)[name];
    return typeof value === "string" && value ? value : undefined;
  } catch {
    return undefined;
  }
}
