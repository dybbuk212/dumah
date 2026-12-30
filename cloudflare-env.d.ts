import type {} from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";

declare global {
  interface CloudflareEnv {
    DUMAH_DB: D1Database;
  }
}

export {};
