import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";
import { D1Store } from "@/lib/storage/d1";
import { PostgresStore } from "@/lib/storage/postgres";
import type { WorkspaceStore } from "@/lib/storage/types";

let postgresStore: PostgresStore | null = null;

/**
 * Resolves the store for the current runtime.
 *
 * Pass the Workers env explicitly from queue handlers, where there is no
 * request context for getCloudflareContext() to read. Route handlers can call
 * getStore() with no argument.
 */
export async function getStore(env?: { DUMAH_DB?: D1Database }): Promise<WorkspaceStore> {
  if (env?.DUMAH_DB) return new D1Store(env.DUMAH_DB);

  try {
    const { env: cloudflareEnv } = getCloudflareContext();
    if (cloudflareEnv.DUMAH_DB) return new D1Store(cloudflareEnv.DUMAH_DB);
  } catch {
    // Local Node.js and standard PostgreSQL deployments have no Workers context.
  }

  postgresStore ??= new PostgresStore();
  return postgresStore;
}
