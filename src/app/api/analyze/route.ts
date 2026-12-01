import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { downloads } from "@/db/schema";
import { detectPlatform, isSafePublicUrl, normalizeUrl } from "@/lib/platforms";
import { isServerlessRuntime } from "@/lib/config";
import { getSessionId } from "@/lib/session";
import {
  ExtractError,
  fetchOEmbedMeta,
  fetchVideoInfo,
  getEnvironment,
  jobCapacity,
  type VideoInfo,
} from "@/lib/extractor";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(request: Request) {
  let body: { url?: unknown } | null = null;
  try {
    body = (await request.json()) as { url?: unknown };
  } catch {
    body = null;
  }

  const rawUrl = typeof body?.url === "string" ? body.url : "";
  const url = normalizeUrl(rawUrl);
  if (!url) {
    return NextResponse.json(
      { ok: false, code: "INVALID_URL", error: "Paste a valid video link to get started." },
      { status: 400 },
    );
  }

  const platform = detectPlatform(url);
  if (!platform || !isSafePublicUrl(url)) {
    return NextResponse.json(
      {
        ok: false,
        code: "UNSUPPORTED",
        error:
          "That domain is not supported yet. We handle YouTube, TikTok, Instagram, Facebook, X (Twitter) and Pinterest links.",
      },
      { status: 422 },
    );
  }

  const env = await getEnvironment();

  let info: VideoInfo;
  let warning: string | null = null;

  try {
    info = await fetchVideoInfo(url);
  } catch (error) {
    if (error instanceof ExtractError && error.code === "ENGINE_MISSING") {
      return NextResponse.json(
        { ok: false, code: "ENGINE_MISSING", error: error.message },
        { status: 503 },
      );
    }
    const meta = await fetchOEmbedMeta(url);
    info = {
      title: meta.title ?? "Video",
      author: meta.author ?? null,
      thumbnail: meta.thumbnail ?? null,
      duration: null,
      viewCount: null,
      uploadDate: null,
      extractor: platform.id,
      webpageUrl: url,
      formats: [],
    };
    warning =
      error instanceof ExtractError
        ? error.message
        : "We could not open this link right now. It may be private, age-restricted or region-locked.";
  }

  let historyId: string | null = null;
  const db = getDb();
  if (db) {
    try {
      const [row] = await db
        .insert(downloads)
        .values({
          sessionId: await getSessionId(true),
          url,
          platform: platform.id,
          title: info.title,
          author: info.author,
          thumbnail: info.thumbnail,
          status: "analyzed",
        })
        .returning({ id: downloads.id });
      historyId = row?.id ?? null;
    } catch (error) {
      console.error("[analyze] could not record history:", error);
      historyId = null;
    }
  }

  return NextResponse.json(
    {
      ok: true,
      url,
      platform: { id: platform.id, name: platform.name, color: platform.color },
      title: info.title,
      author: info.author,
      thumbnail: info.thumbnail,
      duration: info.duration,
      viewCount: info.viewCount,
      uploadDate: info.uploadDate,
      extractor: info.extractor,
      formats: info.formats,
      capabilities: {
        ytdlp: env.ytdlp,
        ffmpeg: env.ffmpeg,
        // Serverless hosts cannot run the engine; the UI adapts instead of failing.
        download: !isServerlessRuntime() && env.ytdlp,
      },
      capacity: jobCapacity(),
      warning,
      historyId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
