import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * The database is OPTIONAL. History is a nice-to-have; the downloader itself must
 * work without it. When DATABASE_URL is missing we return null and every caller
 * already treats persistence as best-effort, so the site still renders.
 */

const globalForDb = globalThis as typeof globalThis & {
  __vidgrabPool?: Pool;
  __vidgrabDb?: NodePgDatabase<Record<string, never>>;
  __vidgrabSchemaReady?: Promise<boolean>;
};

export function databaseUrl(): string | null {
  const url = process.env.DATABASE_URL?.trim();
  return url ? url : null;
}

export function isDbConfigured(): boolean {
  return databaseUrl() !== null;
}

export function getPool(): Pool | null {
  const url = databaseUrl();
  if (!url) return null;
  if (!globalForDb.__vidgrabPool) {
    const pool = new Pool({
      connectionString: url,
      // Fail fast instead of hanging a request for 30s when the DB is unreachable.
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
      max: 5,
    });
    pool.on("error", (error) => console.error("[db] idle client error:", error.message));
    globalForDb.__vidgrabPool = pool;
  }
  return globalForDb.__vidgrabPool;
}

export function getDb(): NodePgDatabase<Record<string, never>> | null {
  const pool = getPool();
  if (!pool) return null;
  if (!globalForDb.__vidgrabDb) {
    globalForDb.__vidgrabDb = drizzle(pool);
  }
  return globalForDb.__vidgrabDb;
}

/** Create the table on a fresh database. Safe to call repeatedly. */
export function ensureSchema(): Promise<boolean> {
  const pool = getPool();
  if (!pool) return Promise.resolve(false);
  if (!globalForDb.__vidgrabSchemaReady) {
    globalForDb.__vidgrabSchemaReady = pool
      .query(
        `CREATE TABLE IF NOT EXISTS downloads (
           id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
           url text NOT NULL,
           platform text NOT NULL,
           title text,
           author text,
           thumbnail text,
           quality text,
           status text NOT NULL DEFAULT 'analyzed',
           file_size bigint,
           created_at timestamptz NOT NULL DEFAULT now()
         )`,
      )
      .then(() => true)
      .catch((error: unknown) => {
        console.error("[db] could not ensure schema:", error);
        // Allow a later retry if the database was simply not up yet.
        globalForDb.__vidgrabSchemaReady = undefined;
        return false;
      });
  }
  return globalForDb.__vidgrabSchemaReady;
}
