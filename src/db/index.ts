import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Hosted Postgres (Neon) runs behind a connection pooler that doesn't support
// prepared statements, and serverless functions should hold few connections.
const hosted = !/localhost|127\.0\.0\.1/.test(url);

// Reuse one connection pool across hot reloads in development.
const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };
const client =
  globalForDb.pgClient ??
  postgres(url, hosted ? { max: 3, prepare: false, idle_timeout: 20 } : { max: 5 });
if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
export { schema };
