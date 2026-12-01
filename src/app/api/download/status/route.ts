import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { downloads } from "@/db/schema";
import { getJob, publicJob } from "@/lib/extractor";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") ?? "";
  const historyId = searchParams.get("historyId");

  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ ok: false, error: "Unknown download job." }, { status: 404 });
  }

  // Persist the terminal state exactly once, keyed by the job itself (not by a
  // module-level Set that would grow forever and be skipped on a restart).
  if (job.status !== "running" && !job.finalized) {
    job.finalized = true;
    const db = getDb();
    const sessionId = await getSessionId(false);
    if (historyId && db && sessionId) {
      try {
        await db
          .update(downloads)
          .set({
            status: job.status === "done" ? "completed" : "failed",
            fileSize: job.size,
          })
          .where(and(eq(downloads.id, historyId), eq(downloads.sessionId, sessionId)));
      } catch (error) {
        console.error("[status] could not finalise history:", error);
      }
    }
  }

  return NextResponse.json(
    { ok: true, job: publicJob(job) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
