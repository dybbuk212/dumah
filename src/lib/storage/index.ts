import { getCloudflareContext } from "@opennextjs/cloudflare";
import { D1Store } from "@/lib/storage/d1";
import { PostgresStore } from "@/lib/storage/postgres";
import type { WorkspaceStore } from "@/lib/storage/types";

let postgresStore: PostgresStore | null = null;

export async function getStore(): Promise<WorkspaceStore> {
  try {
    const { env } = getCloudflareContext();
    if (env.DUMAH_DB) return new D1Store(env.DUMAH_DB);
  } catch {
    // Local Node.js and standard PostgreSQL deployments do not have a Workers context.
  }
  postgresStore ??= new PostgresStore();
  return postgresStore;
}
