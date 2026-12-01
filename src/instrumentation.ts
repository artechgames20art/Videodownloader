export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Create/upgrade the history table on a fresh database. Idempotent, and each
  // statement is independent so an older deployment still boots.
  const { isDbConfigured, ensureSchema, getPool } = await import("@/db");
  if (isDbConfigured()) {
    const ready = await ensureSchema();
    const pool = getPool();
    if (ready && pool) {
      // Newer columns/indexes for databases created by an older release.
      const upgrades = [
        `ALTER TABLE downloads ADD COLUMN IF NOT EXISTS session_id text`,
        `CREATE INDEX IF NOT EXISTS downloads_session_created_idx ON downloads (session_id, created_at)`,
      ];
      for (const statement of upgrades) {
        try {
          await pool.query(statement);
        } catch (error) {
          console.error("[db] schema upgrade failed:", error);
        }
      }
    }
  }

  // A serverless host cannot run yt-dlp; skip the install attempt entirely.
  if (process.env.VERCEL) return;

  const { ensureEngine } = await import("@/lib/engine");
  const { startJobJanitor } = await import("@/lib/extractor");
  startJobJanitor();
  ensureEngine().catch((error) => console.error("[engine] warm-up failed:", error));
}
