import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { downloads } from "@/db/schema";
import { createDownloadJob, ExtractError, isAtCapacity } from "@/lib/extractor";
import {
  detectPlatform,
  isSafePublicUrl,
  isSafeSelector,
  normalizeUrl,
} from "@/lib/platforms";
import { isServerlessRuntime } from "@/lib/config";
import { getSessionId } from "@/lib/session";
import { and, eq } from "drizzle-orm";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(request: Request) {
  let body: Record<string, unknown> | null = null;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  const url = normalizeUrl(typeof body?.url === "string" ? body.url : "");
  const selector = typeof body?.selector === "string" ? body.selector.trim() : "";

  if (!url || !selector) {
    return NextResponse.json(
      { ok: false, error: "A link and a format selection are required." },
      { status: 400 },
    );
  }

  // This endpoint feeds a child process. It must enforce the SAME rules as
  // /api/analyze: known platform, public host, and a selector that is really a
  // format selector and not a smuggled CLI flag.
  const platform = detectPlatform(url);
  if (!platform || !isSafePublicUrl(url)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "This link cannot be downloaded. Only public links from YouTube, TikTok, Instagram, Facebook, X (Twitter) and Pinterest are allowed.",
      },
      { status: 422 },
    );
  }

  if (!isSafeSelector(selector)) {
    return NextResponse.json({ ok: false, error: "Invalid format selection." }, { status: 400 });
  }

  if (isServerlessRuntime()) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Downloads are disabled in this hosted preview. Run the app with the Docker image to enable server-side downloads.",
      },
      { status: 503 },
    );
  }

  if (isAtCapacity()) {
    return NextResponse.json(
      { ok: false, error: "The server is busy. Please try again in a moment." },
      { status: 429, headers: { "Retry-After": "30" } },
    );
  }

  const historyId = typeof body?.historyId === "string" ? body.historyId : null;
  const quality = typeof body?.quality === "string" ? body.quality.slice(0, 40) : null;

  try {
    const job = await createDownloadJob({
      url,
      selector,
      title: typeof body?.title === "string" ? body.title.slice(0, 200) : null,
      needsMerge: body?.needsMerge === true,
      toMp3: body?.toMp3 === true,
      height: typeof body?.height === "number" ? body.height : null,
    });

    const db = getDb();
    const sessionId = await getSessionId(false);
    if (historyId && db && sessionId) {
      try {
        await db
          .update(downloads)
          .set({ status: "downloading", quality })
          .where(and(eq(downloads.id, historyId), eq(downloads.sessionId, sessionId)));
      } catch (error) {
        console.error("[download] could not update history:", error);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        job: {
          id: job.id,
          status: job.status,
          progress: job.progress,
          error: job.error,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ExtractError && error.code === "BUSY") {
      return NextResponse.json({ ok: false, error: error.message }, { status: 429 });
    }
    const message =
      error instanceof ExtractError ? error.message : "Could not start the download.";
    const status = error instanceof ExtractError && error.code === "ENGINE_MISSING" ? 503 : 500;
    if (!(error instanceof ExtractError)) console.error("[download] failed to start:", error);
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
