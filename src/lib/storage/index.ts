import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";
import { D1Store } from "@/lib/storage/d1";
import { PostgresStore } from "@/lib/storage/postgres";
import type { WorkspaceStore } from "@/lib/storage/types";

let postgresStore: PostgresStore | null = null;

/** D1 when a Workers context or an explicit env is present; PostgreSQL otherwise. */
export async function getStore(env?: { DUMAH_DB?: D1Database }): Promise<WorkspaceStore> {
  try {
    const context = getCloudflareContext();
    if (context?.env?.DUMAH_DB) return new D1Store(context.env.DUMAH_DB as D1Database);
  } catch {
    // Local Node.js and standard PostgreSQL deployments do not have a Workers context.
  }
  if (env?.DUMAH_DB) return new D1Store(env.DUMAH_DB);
  postgresStore ??= new PostgresStore();
  return postgresStore;
}
