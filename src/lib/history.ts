import { and, desc, eq, sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/db";
import { downloads } from "@/db/schema";
import { getSessionId } from "@/lib/session";

/** Shared query so the server-rendered page and the API never drift apart. */
export type HistoryRecord = {
  id: string;
  url: string;
  platform: string;
  title: string | null;
  author: string | null;
  thumbnail: string | null;
  quality: string | null;
  status: string;
  fileSize: number | null;
  createdAt: Date;
};

export type HistoryStats = { total: number; completed: number; bytes: number };

export const EMPTY_STATS: HistoryStats = { total: 0, completed: 0, bytes: 0 };

export async function loadHistory(
  sessionId: string | null,
  limit = 24,
): Promise<{ history: HistoryRecord[]; stats: HistoryStats; persistent: boolean }> {
  const db = getDb();
  if (!db || !sessionId || !isDbConfigured()) {
    return { history: [], stats: EMPTY_STATS, persistent: false };
  }

  try {
    const rows = await db
      .select({
        id: downloads.id,
        url: downloads.url,
        platform: downloads.platform,
        title: downloads.title,
        author: downloads.author,
        thumbnail: downloads.thumbnail,
        quality: downloads.quality,
        status: downloads.status,
        fileSize: downloads.fileSize,
        createdAt: downloads.createdAt,
      })
      .from(downloads)
      .where(eq(downloads.sessionId, sessionId))
      .orderBy(desc(downloads.createdAt))
      .limit(limit);

    const [totals] = await db
      .select({
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${downloads.status} = 'completed')::int`,
        bytes: sql<number>`coalesce(sum(${downloads.fileSize}), 0)::bigint`,
      })
      .from(downloads)
      .where(eq(downloads.sessionId, sessionId));

    return {
      history: rows,
      stats: {
        total: Number(totals?.total ?? 0),
        completed: Number(totals?.completed ?? 0),
        bytes: Number(totals?.bytes ?? 0),
      },
      persistent: true,
    };
  } catch (error) {
    console.error("[history] query failed:", error);
    return { history: [], stats: EMPTY_STATS, persistent: false };
  }
}

export async function deleteHistoryRecord(id: string, sessionId: string | null): Promise<boolean> {
  const db = getDb();
  if (!db || !sessionId) return false;
  const deleted = await db
    .delete(downloads)
    .where(and(eq(downloads.id, id), eq(downloads.sessionId, sessionId)))
    .returning({ id: downloads.id });
  return deleted.length > 0;
}

export async function clearHistory(sessionId: string | null): Promise<boolean> {
  const db = getDb();
  if (!db || !sessionId) return false;
  await db.delete(downloads).where(eq(downloads.sessionId, sessionId));
  return true;
}

export async function getSessionFromCookie(): Promise<string | null> {
  return getSessionId(false);
}
