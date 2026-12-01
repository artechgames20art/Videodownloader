import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { ensureEngine, type YtDlpBin } from "@/lib/engine";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";

export type MediaKind = "video" | "audio";

export type MediaFormat = {
  id: string;
  kind: MediaKind;
  label: string;
  resolution: string;
  height: number | null;
  ext: string;
  vcodec: string | null;
  acodec: string | null;
  fps: number | null;
  fileSize: number | null;
  needsMerge: boolean;
  needsFfmpeg: boolean;
  selector: string;
  note: string | null;
};

export type VideoInfo = {
  title: string;
  author: string | null;
  thumbnail: string | null;
  duration: number | null;
  viewCount: number | null;
  uploadDate: string | null;
  extractor: string;
  webpageUrl: string;
  formats: MediaFormat[];
};

export type EnvInfo = { ytdlp: boolean; ffmpeg: boolean; ffmpegPath: string | null };

type RawFormat = {
  format_id?: string;
  ext?: string;
  resolution?: string;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  vcodec?: string | null;
  acodec?: string | null;
  filesize?: number | null;
  filesize_approx?: number | null;
  tbr?: number | null;
  abr?: number | null;
  vbr?: number | null;
  format_note?: string | null;
};

type RawInfo = {
  title?: string;
  uploader?: string;
  channel?: string;
  thumbnail?: string;
  duration?: number | null;
  view_count?: number | null;
  upload_date?: string | null;
  extractor_key?: string;
  webpage_url?: string;
  url?: string;
  ext?: string;
  formats?: RawFormat[];
  error?: string;
};

const JOBS_ROOT = path.join(tmpdir(), "vidgrab-jobs");

const globalForVidGrab = globalThis as typeof globalThis & {
  __vidgrabJobs?: Map<string, DownloadJob>;
};

/* ------------------------------------------------------------------ */
/* process helpers                                                     */
/* ------------------------------------------------------------------ */

function runProcess(
  bin: string,
  args: string[],
  timeoutMs: number,
  maxBuffer = 60_000_000,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    } catch (error) {
      resolve({ code: -1, stdout: "", stderr: error instanceof Error ? error.message : String(error) });
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(-1);
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < maxBuffer) stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < 20_000) stderr += chunk.toString();
    });
    child.on("error", (error) => {
      stderr += `\n${error.message}`;
      finish(-1);
    });
    child.on("close", (code) => finish(code ?? -1));
  });
}

/** Locate (and install if needed) a working yt-dlp entrypoint. */
export async function resolveYtDlp(): Promise<YtDlpBin | null> {
  const engine = await ensureEngine();
  return engine.ytdlp;
}

export async function getEnvironment(): Promise<EnvInfo> {
  const engine = await ensureEngine();
  return { ytdlp: engine.ytdlp !== null, ffmpeg: engine.ffmpeg !== null, ffmpegPath: engine.ffmpeg };
}

/* ------------------------------------------------------------------ */
/* format building                                                     */
/* ------------------------------------------------------------------ */

/** Higher = plays on more devices (H.264 > VP9 > HEVC > AV1). */
function codecScore(vcodec: string | null | undefined): number {
  const v = (vcodec ?? "").toLowerCase();
  if (v.startsWith("avc") || v.startsWith("h264")) return 80;
  if (v.startsWith("vp9") || v.startsWith("vp09")) return 45;
  if (v.startsWith("hev") || v.startsWith("hvc") || v.startsWith("h265") || v.startsWith("bytevc1")) return 20;
  return 0;
}

function scoreFormat(f: RawFormat): number {
  let score = 0;
  if (f.ext === "mp4") score += 100;
  score += codecScore(f.vcodec);
  if ((f.acodec ?? "").startsWith("mp4a")) score += 30;
  if (f.filesize || f.filesize_approx) score += 25;
  score += Math.min(40, (f.tbr ?? 0) / 100);
  return score;
}

/** Exact size when the source reports it, otherwise a bitrate-based estimate. */
function sizeOf(f: RawFormat, duration: number | null): number | null {
  const exact = f.filesize ?? f.filesize_approx ?? null;
  if (exact && exact > 0) return exact;
  const bitrate = f.tbr ?? f.vbr ?? f.abr ?? null;
  if (bitrate && duration) return Math.round((bitrate * 1000 * duration) / 8);
  return null;
}

function labelForHeight(height: number): string {
  if (height >= 2160) return "4K";
  if (height >= 1440) return "2K";
  return `${height}p`;
}

function buildFormats(info: RawInfo, ffmpeg: boolean): MediaFormat[] {
  const all = (info.formats ?? []).filter((f) => Boolean(f.format_id));
  const videos = all.filter((f) => Boolean(f.vcodec) && f.vcodec !== "none");
  const audios = all.filter(
    (f) => (!f.vcodec || f.vcodec === "none") && Boolean(f.acodec) && f.acodec !== "none",
  );

  const duration = typeof info.duration === "number" && info.duration > 0 ? info.duration : null;
  const bestAudio = [...audios].sort((a, b) => scoreFormat(b) - scoreFormat(a))[0] ?? null;
  const out: MediaFormat[] = [];

  // Use the shorter side so vertical video (1080x1920) is labelled 1080p, not 2K.
  const qualityOf = (f: RawFormat) => {
    const w = f.width ?? 0;
    const h = f.height ?? 0;
    if (w > 0 && h > 0) return Math.min(w, h);
    return h || w || 0;
  };

  const heights = Array.from(new Set(videos.map(qualityOf)))
    .filter((h) => h > 0)
    .sort((a, b) => b - a);

  for (const height of heights) {
    const group = videos.filter((f) => qualityOf(f) === height);
    const progressive = group.filter((f) => Boolean(f.acodec) && f.acodec !== "none");

    if (progressive.length > 0) {
      const best = [...progressive].sort((a, b) => scoreFormat(b) - scoreFormat(a))[0];
      out.push({
        id: `v-${best.format_id}`,
        kind: "video",
        label: labelForHeight(height),
        resolution: best.resolution && best.resolution !== "audio only" ? best.resolution : `${height}p`,
        height,
        ext: best.ext ?? "mp4",
        vcodec: best.vcodec ?? null,
        acodec: best.acodec ?? null,
        fps: best.fps ?? null,
        fileSize: sizeOf(best, duration),
        needsMerge: false,
        needsFfmpeg: false,
        selector: best.format_id as string,
        note: null,
      });
      continue;
    }

    if (!ffmpeg || group.length === 0) continue;

    const best = [...group].sort((a, b) => scoreFormat(b) - scoreFormat(a))[0];
    const audioId = bestAudio?.format_id ?? "bestaudio";
    const combined =
      (sizeOf(best, duration) ?? 0) + (bestAudio ? sizeOf(bestAudio, duration) ?? 0 : 0) || null;
    out.push({
      id: `v-${best.format_id}+${audioId}`,
      kind: "video",
      label: labelForHeight(height),
      resolution: best.resolution && best.resolution !== "audio only" ? best.resolution : `${height}p`,
      height,
      ext: "mp4",
      vcodec: best.vcodec ?? null,
      acodec: bestAudio?.acodec ?? null,
      fps: best.fps ?? null,
      fileSize: combined,
      needsMerge: true,
      needsFfmpeg: true,
      selector: `${best.format_id}+${audioId}`,
      note: "Best video + best audio, merged into one MP4 on our server.",
    });
  }

  if (bestAudio) {
    const bitrate = Math.round(bestAudio.abr ?? bestAudio.tbr ?? 128);
    const ext = bestAudio.ext === "webm" || bestAudio.ext === "opus" ? "webm" : (bestAudio.ext ?? "m4a");
    out.push({
      id: `a-${bestAudio.format_id}`,
      kind: "audio",
      label: "Original audio",
      resolution: `${bitrate} kbps`,
      height: null,
      ext,
      vcodec: null,
      acodec: bestAudio.acodec ?? null,
      fps: null,
      fileSize: sizeOf(bestAudio, duration),
      needsMerge: false,
      needsFfmpeg: false,
      selector: bestAudio.format_id as string,
      note: "Original audio stream, no re-encode.",
    });
  }

  if (ffmpeg) {
    out.push({
      id: "a-mp3",
      kind: "audio",
      label: "MP3",
      resolution: "320 kbps",
      height: null,
      ext: "mp3",
      vcodec: null,
      acodec: "mp3",
      fps: null,
      fileSize: null,
      needsMerge: false,
      needsFfmpeg: true,
      selector: "bestaudio/best",
      note: "Converted to a universal MP3 file.",
    });
  }

  if (out.length === 0 && info.url) {
    out.push({
      id: "best",
      kind: "video",
      label: "Best available",
      resolution: info.formats?.[0]?.resolution ?? "source",
      height: null,
      ext: info.ext ?? "mp4",
      vcodec: null,
      acodec: null,
      fps: null,
      fileSize: null,
      needsMerge: false,
      needsFfmpeg: false,
      selector: "best",
      note: null,
    });
  }

  return out;
}

/* ------------------------------------------------------------------ */
/* analyse                                                             */
/* ------------------------------------------------------------------ */

export class ExtractError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Turn raw yt-dlp stderr into a short, human message. */
export function friendlyError(raw: string): string {
  const text = raw
    .replace(/\u001b\[[0-9;]*m/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";

  const patterns: Array<[RegExp, string]> = [
    [
      /private video|login|sign in to confirm|cookies are|requires authentication/i,
      "This video is private or needs a login, so it cannot be fetched.",
    ],
    [/age[- ]?restricted|confirm your age/i, "This video is age-restricted and cannot be fetched."],
    [
      /not available in your country|geo.?restrict|not made this video available/i,
      "This video is region-locked and not available from our servers.",
    ],
    [
      /rate.?limit|too many requests|\b429\b|unexpected response|temporarily unavailable|\b403\b/i,
      "The source is rate-limiting us right now. Please retry in a minute.",
    ],
    // These two must come BEFORE the generic rule below: "ffmpeg not found"
    // would otherwise be reported as a missing video, and "Unsupported URL"
    // as an unavailable one.
    [/unsupported url/i, "No downloadable video was found at this link."],
    [/ffmpeg/i, "This quality needs FFmpeg, which is not installed on the server."],
    [
      /unavailable|does not exist|removed|deleted|not found|no video/i,
      "This video is unavailable — it may have been removed or made private.",
    ],
  ];

  for (const [pattern, message] of patterns) {
    if (pattern.test(text)) return message;
  }

  const cleaned = text.replace(/^.*?ERROR:\s*/i, "").replace(/\[[^\]]+\]\s*/g, "").trim();
  return (cleaned || text).slice(0, 180);
}

export async function fetchVideoInfo(url: string): Promise<VideoInfo> {
  const env = await getEnvironment();
  const bin = await resolveYtDlp();
  if (!env.ytdlp || !bin) {
    throw new ExtractError("ENGINE_MISSING", "Download engine is not available on this server.");
  }

  const args = [
    "-J",
    "--no-playlist",
    "--no-warnings",
    "--skip-download",
    "--socket-timeout",
    "20",
    url,
  ];
  if (env.ffmpegPath) args.push("--ffmpeg-location", env.ffmpegPath);

  const result = await runProcess(bin.cmd, [...bin.prefix, ...args], 75_000);
  if (result.code !== 0 || !result.stdout.trim()) {
    const detail = friendlyError(result.stderr || "");
    throw new ExtractError(
      "EXTRACT_FAILED",
      detail || "Could not read this video. It may be private, deleted or region-locked.",
    );
  }

  let data: RawInfo;
  try {
    data = JSON.parse(result.stdout) as RawInfo;
  } catch {
    throw new ExtractError("EXTRACT_FAILED", "The video service returned an unreadable response.");
  }

  if (data.error) throw new ExtractError("EXTRACT_FAILED", data.error);

  return {
    title: data.title?.trim() || "Untitled video",
    author: data.uploader || data.channel || null,
    thumbnail: data.thumbnail || null,
    duration: typeof data.duration === "number" ? data.duration : null,
    viewCount: typeof data.view_count === "number" ? data.view_count : null,
    uploadDate: data.upload_date ? data.upload_date.replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3") : null,
    extractor: data.extractor_key || "generic",
    webpageUrl: data.webpage_url || url,
    formats: buildFormats(data, env.ffmpeg),
  };
}

/** Lightweight metadata fallback used when the heavy extractor fails. */
export async function fetchOEmbedMeta(url: string): Promise<Partial<VideoInfo>> {
  const endpoints: Array<{ test: RegExp; build: (u: string) => string }> = [
    {
      test: /(youtube\.com|youtu\.be)/i,
      build: (u) => `https://www.youtube.com/oembed?url=${encodeURIComponent(u)}&format=json`,
    },
    {
      test: /tiktok\.com/i,
      build: (u) => `https://www.tiktok.com/oembed?url=${encodeURIComponent(u)}`,
    },
    {
      test: /twitter\.com|x\.com|t\.co/i,
      build: (u) => `https://publish.twitter.com/oembed?url=${encodeURIComponent(u)}`,
    },
    {
      test: /facebook\.com|fb\.watch/i,
      build: (u) =>
        `https://www.facebook.com/plugins/post/oembed.json/?url=${encodeURIComponent(u)}`,
    },
  ];

  const endpoint = endpoints.find((e) => e.test.test(url));
  if (!endpoint) return {};

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const response = await fetch(endpoint.build(url), {
      signal: controller.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; VidGrabBot/1.0)" },
    });
    clearTimeout(timer);
    if (!response.ok) return {};
    const data = (await response.json()) as Record<string, unknown>;
    return {
      title: typeof data.title === "string" ? data.title : undefined,
      author: typeof data.author_name === "string" ? data.author_name : undefined,
      thumbnail: typeof data.thumbnail_url === "string" ? data.thumbnail_url : undefined,
    };
  } catch {
    return {};
  }
}

/* ------------------------------------------------------------------ */
/* download jobs                                                       */
/* ------------------------------------------------------------------ */

export type DownloadJob = {
  id: string;
  url: string;
  title: string | null;
  status: "running" | "done" | "error";
  progress: number;
  speed: string | null;
  eta: string | null;
  phase: string;
  filename: string | null;
  filepath: string | null;
  size: number | null;
  error: string | null;
  createdAt: number;
  /** pid of the running yt-dlp process, so cleanup can kill it */
  pid: number | null;
  /** terminal state already written back to the database */
  finalized: boolean;
};

function jobs(): Map<string, DownloadJob> {
  if (!globalForVidGrab.__vidgrabJobs) {
    globalForVidGrab.__vidgrabJobs = new Map<string, DownloadJob>();
  }
  return globalForVidGrab.__vidgrabJobs;
}

export function sanitizeFilename(value: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  return cleaned || "video";
}

export function publicJob(job: DownloadJob | undefined) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    progress: job.progress,
    speed: job.speed,
    eta: job.eta,
    phase: job.phase,
    filename: job.filename,
    size: job.size,
    error: job.error,
    title: job.title,
  };
}

const JOB_TTL_MS = 30 * 60 * 1000;

function cleanupOldJobs(maxAgeMs = JOB_TTL_MS) {
  const now = Date.now();
  for (const [id, job] of jobs()) {
    const expired = now - job.createdAt > maxAgeMs;
    if (!expired) continue;
    // A stuck run must not leak its process or its files forever.
    if (job.status === "running" && job.pid) {
      try {
        process.kill(job.pid, "SIGKILL");
      } catch {
        /* already gone */
      }
    }
    jobs().delete(id);
    rmSync(path.join(JOBS_ROOT, id), { recursive: true, force: true });
  }
}

/** Periodic janitor so /tmp does not fill up when the app is idle. */
let janitorStarted = false;
export function startJobJanitor() {
  if (janitorStarted) return;
  janitorStarted = true;
  const timer = setInterval(() => {
    try {
      cleanupOldJobs();
    } catch (error) {
      console.error("[jobs] cleanup failed:", error);
    }
  }, 5 * 60 * 1000);
  // Do not keep the process alive just for housekeeping.
  if (typeof timer.unref === "function") timer.unref();
}

/* ------------------------------------------------------------------ */
/* capacity control                                                    */
/* ------------------------------------------------------------------ */

/**
 * Every job spawns yt-dlp and possibly ffmpeg. Without a cap a handful of
 * requests saturate CPU/disk and all of them fail. Queue instead of thrashing.
 */
const MAX_CONCURRENT_JOBS = Number(process.env.MAX_CONCURRENT_JOBS ?? 2);
const MAX_QUEUE_LENGTH = Number(process.env.MAX_QUEUE_LENGTH ?? 12);

const queue: Array<() => void> = [];
let active = 0;

export function jobCapacity() {
  return { active, queued: queue.length, max: MAX_CONCURRENT_JOBS };
}

export function isAtCapacity(): boolean {
  return active >= MAX_CONCURRENT_JOBS && queue.length >= MAX_QUEUE_LENGTH;
}

/** Resolves when a slot is free. Caller must call release() when done. */
function acquireSlot(): Promise<() => void> {
  return new Promise((resolve) => {
    const grant = () => {
      active += 1;
      let released = false;
      resolve(() => {
        if (released) return;
        released = true;
        active -= 1;
        const next = queue.shift();
        if (next) next();
      });
    };
    if (active < MAX_CONCURRENT_JOBS) grant();
    else queue.push(grant);
  });
}

export type CreateJobInput = {
  url: string;
  selector: string;
  title?: string | null;
  needsMerge?: boolean;
  toMp3?: boolean;
  height?: number | null;
};

export async function createDownloadJob(input: CreateJobInput): Promise<DownloadJob> {
  const env = await getEnvironment();
  const bin = await resolveYtDlp();
  if (!env.ytdlp || !bin) {
    throw new ExtractError("ENGINE_MISSING", "Download engine is not available on this server.");
  }
  if ((input.needsMerge || input.toMp3) && !env.ffmpegPath) {
    throw new ExtractError(
      "FFMPEG_MISSING",
      "This option needs FFmpeg on the server, which is not installed. Pick another quality.",
    );
  }

  if (isAtCapacity()) {
    throw new ExtractError("BUSY", "The server is busy right now. Please try again in a moment.");
  }

  cleanupOldJobs();

  const id = randomUUID();
  const dir = path.join(JOBS_ROOT, id);
  mkdirSync(dir, { recursive: true });

  // Fallback chain: exact format → same-height best → overall best.
  let selector = input.selector;
  if (!input.toMp3 && selector !== "best") {
    const h = input.height && input.height > 0 ? Math.round(input.height) : null;
    const cap = h ? `[height<=${Math.max(h, 1)}]` : "";
    selector = env.ffmpegPath
      ? `${selector}/bv*${cap}+ba/b${cap}/bv*+ba/b`
      : `${selector}/b${cap}/b`;
  }

  const args = [
    "--no-playlist",
    "--newline",
    "--progress",
    "--no-warnings",
    "--no-part",
    "--socket-timeout",
    "25",
    "--retries",
    "5",
    "--fragment-retries",
    "5",
    "-f",
    selector,
    "-o",
    path.join(dir, "out.%(ext)s"),
  ];
  if (input.toMp3) args.push("-x", "--audio-format", "mp3", "--audio-quality", "0");
  if (env.ffmpegPath && !input.toMp3) args.push("--merge-output-format", "mp4");
  if (env.ffmpegPath) args.push("--ffmpeg-location", env.ffmpegPath);
  args.push(input.url);

  const job: DownloadJob = {
    id,
    url: input.url,
    title: input.title ?? null,
    status: "running",
    progress: 0,
    speed: null,
    eta: null,
    phase: "Starting…",
    filename: null,
    filepath: null,
    size: null,
    error: null,
    createdAt: Date.now(),
    pid: null,
    finalized: false,
  };
  jobs().set(id, job);

  const release = await acquireSlot();
  runAttempt(job, bin, args, dir, 1, release);
  return job;
}

const MAX_ATTEMPTS = 2;
/** Hard ceiling for one yt-dlp run. 4K merges are slow, but not this slow. */
const ATTEMPT_TIMEOUT_MS = 20 * 60 * 1000;

function runAttempt(
  job: DownloadJob,
  bin: YtDlpBin,
  args: string[],
  dir: string,
  attempt: number,
  release: () => void,
) {
  let child: ChildProcess;
  try {
    child = spawn(/* turbopackIgnore: true */ bin.cmd, [...bin.prefix, ...args], {
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    job.status = "error";
    job.error = error instanceof Error ? error.message : "Failed to start download.";
    release();
    return;
  }

  job.pid = child.pid ?? null;

  const killTimer = setTimeout(() => {
    try {
      child.kill("SIGKILL");
    } catch {
      /* ignore */
    }
  }, ATTEMPT_TIMEOUT_MS);

  const progressRe =
    /\[download\]\s+(\d{1,3}(?:\.\d+)?)%(?:\s+of\s+~?\s*([\d.]+\s*[KMGT]?i?B))?(?:\s+at\s+([^ ]+))?(?:\s+ETA\s+(\S+))?/;

  let stderr = "";
  child.stdout?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    for (const line of text.split("\n")) {
      if (line.includes("[download] Destination:")) {
        job.phase = "Downloading…";
      } else if (line.includes("[Merger]")) {
        job.phase = "Merging video + audio…";
        job.progress = 99;
      } else if (line.includes("[ExtractAudio]")) {
        job.phase = "Converting to MP3…";
        job.progress = 99;
      } else if (line.includes("[FixupM3u8]")) {
        job.phase = "Fixing container…";
      }
      const match = progressRe.exec(line);
      if (match) {
        job.progress = Math.min(99.5, parseFloat(match[1]));
        if (match[3]) {
          job.speed = match[3].endsWith("/s") ? match[3] : `${match[3]}/s`;
        }
        if (match[4]) job.eta = match[4];
        if (job.phase === "Starting…") job.phase = "Downloading…";
      }
    }
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    if (stderr.length < 20_000) stderr += chunk.toString();
  });
  let spawnError: string | null = null;
  child.on("error", (error) => {
    spawnError = error.message;
  });
  let closed = false;
  child.on("close", (code) => {
    if (closed) return;
    closed = true;
    clearTimeout(killTimer);
    job.pid = null;
    if (code !== 0) {
      const message = friendlyError(stderr) || spawnError || `Download failed (exit code ${code}).`;
      const permanent = /private|login|age-restricted|region-locked|removed/i.test(message);
      if (attempt < MAX_ATTEMPTS && !permanent) {
        job.phase = `Retrying (attempt ${attempt + 1})…`;
        job.progress = 0;
        try {
          for (const f of readdirSync(dir)) rmSync(path.join(dir, f), { force: true });
        } catch {
          /* ignore */
        }
        setTimeout(() => runAttempt(job, bin, args, dir, attempt + 1, release), 2500);
        return;
      }
      job.status = "error";
      job.error = message;
      release();
      return;
    }
    try {
      const files = readdirSync(dir).filter((f) => !/\.(part|ytdl|temp|download)$/i.test(f));
      if (files.length === 0) {
        job.status = "error";
        job.error = "No file was produced.";
        release();
        return;
      }
      // Prefer the final merged "out.<ext>" over intermediate "out.f137.mp4" pieces.
      const finals = files.filter((f) => /^out\.[a-z0-9]+$/i.test(f));
      const best = (finals.length ? finals : files)
        .map((f) => ({ f, size: statSync(path.join(dir, f)).size }))
        .sort((a, b) => b.size - a.size)[0];
      const filepath = path.join(dir, best.f);
      job.filepath = filepath;
      job.size = best.size;
      const ext = path.extname(best.f).replace(".", "") || "mp4";
      job.filename = `${sanitizeFilename(job.title || "video")}.${ext}`;
      job.status = "done";
      job.progress = 100;
      job.phase = "Ready";
      release();
    } catch (error) {
      job.status = "error";
      job.error = error instanceof Error ? error.message : "Could not read the output file.";
      release();
    }
  });
}

export function getJob(id: string): DownloadJob | undefined {
  return jobs().get(id);
}

export function deleteJob(id: string) {
  const job = jobs().get(id);
  if (!job) return;
  jobs().delete(id);
  rmSync(path.join(JOBS_ROOT, id), { recursive: true, force: true });
}

export const MIME_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mkv: "video/x-matroska",
  mov: "video/quicktime",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  opus: "audio/ogg",
  jpg: "image/jpeg",
  png: "image/png",
};

export function mimeForFile(filename: string): string {
  const ext = path.extname(filename).replace(".", "").toLowerCase();
  return MIME_TYPES[ext] ?? "application/octet-stream";
}
