import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/db";
import { getEnvironment, jobCapacity } from "@/lib/extractor";
import { isServerlessRuntime } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Deployment healthcheck. Reports the things that can actually break this app:
 * the engine binaries, not just the database.
 */
export async function GET() {
  const [database, engine] = await Promise.all([checkDatabase(), getEnvironment().catch(() => null)]);
  const serverless = isServerlessRuntime();
  const downloadsAvailable = !serverless && Boolean(engine?.ytdlp);

  const ok = database.configured ? database.ok : true;

  return NextResponse.json(
    {
      ok,
      database,
      engine: {
        ytdlp: Boolean(engine?.ytdlp),
        ffmpeg: Boolean(engine?.ffmpeg),
        serverless,
      },
      downloads: {
        available: downloadsAvailable,
        reason: downloadsAvailable
          ? null
          : serverless
            ? "Serverless runtime cannot run yt-dlp/ffmpeg. Deploy the Dockerfile for downloads."
            : "yt-dlp is not installed on this host.",
        capacity: jobCapacity(),
      },
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}

async function checkDatabase(): Promise<{ configured: boolean; ok: boolean; error?: string }> {
  if (!isDbConfigured()) return { configured: false, ok: true };
  const db = getDb();
  if (!db) return { configured: true, ok: false, error: "database client unavailable" };
  try {
    await db.execute(sql`select 1`);
    return { configured: true, ok: true };
  } catch (error) {
    console.error("[health] database check failed:", error);
    return { configured: true, ok: false, error: "database unreachable" };
  }
}
