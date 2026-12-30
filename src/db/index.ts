import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
const globalForDb = globalThis as typeof globalThis & {
  __dumahPostgresPool?: Pool;
  __dumahPostgresClient?: ReturnType<typeof drizzle>;
};

type PostgresClient = ReturnType<typeof drizzle>;

function getPostgresClient(): PostgresClient {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required when no Cloudflare D1 binding is available.");
  }
  if (globalForDb.__dumahPostgresClient) return globalForDb.__dumahPostgresClient;

  const pool = globalForDb.__dumahPostgresPool ?? new Pool({ connectionString: databaseUrl });
  const client = drizzle(pool);
  globalForDb.__dumahPostgresPool = pool;
  if (process.env.NODE_ENV !== "production") globalForDb.__dumahPostgresClient = client;
  return client;
}

// A lazy proxy lets the same server bundle load in Cloudflare Workers, where the
// active persistence layer is D1 and DATABASE_URL is intentionally absent.
export const db = new Proxy({} as PostgresClient, {
  get(_target, property) {
    const client = getPostgresClient();
    const value = Reflect.get(client, property);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
