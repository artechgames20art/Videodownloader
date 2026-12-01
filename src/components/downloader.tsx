"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  TbAlertTriangle,
  TbArrowDown,
  TbCheck,
  TbCircleCheck,
  TbClipboard,
  TbClock,
  TbDownload,
  TbExternalLink,
  TbEye,
  TbHistory,
  TbLink,
  TbMusic,
  TbPlayerPlay,
  TbRefresh,
  TbTrash,
  TbX,
} from "react-icons/tb";
import {
  detectPlatform,
  formatBytes,
  formatCount,
  formatDuration,
  normalizeUrl,
  PLATFORMS,
} from "@/lib/platforms";
import type { MediaFormat } from "@/lib/extractor";
import { PlatformIcon, Spinner } from "@/components/icons";

export type HistoryItem = {
  id: string;
  url: string;
  platform: string;
  title: string | null;
  author: string | null;
  thumbnail: string | null;
  quality: string | null;
  status: string;
  fileSize: number | null;
  createdAt: string;
};

export type Stats = { total: number; completed: number; bytes: number };

type AnalyzeResult = {
  ok: true;
  url: string;
  platform: { id: string; name: string; color: string };
  title: string;
  author: string | null;
  thumbnail: string | null;
  duration: number | null;
  viewCount: number | null;
  uploadDate: string | null;
  formats: MediaFormat[];
  capabilities: { ytdlp: boolean; ffmpeg: boolean; download?: boolean };
  warning: string | null;
  historyId: string | null;
};

type JobState = {
  jobId: string | null;
  status: "idle" | "running" | "done" | "error";
  progress: number;
  speed: string | null;
  eta: string | null;
  phase: string;
  error: string | null;
  filename: string | null;
};

const EMPTY_JOB: JobState = {
  jobId: null,
  status: "idle",
  progress: 0,
  speed: null,
  eta: null,
  phase: "Starting…",
  error: null,
  filename: null,
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A quantised clock. Reading Date.now() during render is impure, so the value
 * lives in an external store: null on the server (and on the first client render,
 * which keeps hydration exact), then ticks once a minute on the client.
 */
function useNow(intervalMs = 60_000): number | null {
  return useSyncExternalStore(
    (onChange) => {
      const timer = setInterval(onChange, intervalMs);
      return () => clearInterval(timer);
    },
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => null,
  );
}

function timeAgo(iso: string, now: number) {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function platformMeta(id: string) {
  return PLATFORMS.find((p) => p.id === id);
}

export default function Downloader({
  initialHistory,
  initialStats,
  engineOnline = true,
  serverless = false,
}: {
  initialHistory: HistoryItem[];
  initialStats: Stats;
  engineOnline?: boolean;
  serverless?: boolean;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [jobs, setJobs] = useState<Record<string, JobState>>({});
  const [history, setHistory] = useState<HistoryItem[]>(initialHistory);
  const [stats, setStats] = useState<Stats>(initialStats);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const mounted = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mounted.current = true;
    inputRef.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const updateJob = useCallback((key: string, patch: Partial<JobState>) => {
    setJobs((prev) => ({ ...prev, [key]: { ...(prev[key] ?? EMPTY_JOB), ...patch } }));
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/history", { cache: "no-store" });
      const data = await res.json();
      if (data?.ok) {
        setHistory(data.items ?? []);
        setStats(data.stats ?? { total: 0, completed: 0, bytes: 0 });
      }
    } catch {
      /* ignore */
    }
  }, []);

  const detected = url.trim() ? detectPlatform(url.trim()) : null;

  const handleAnalyze = useCallback(
    async (override?: string) => {
      const value = (override ?? url).trim();
      if (!value) {
        setError("Paste a video link first.");
        return;
      }
      const normalized = normalizeUrl(value);
      if (!normalized) {
        setError("That doesn't look like a link. Paste the full URL, e.g. https://youtu.be/abc123");
        return;
      }
      const platform = detectPlatform(normalized);
      if (!platform) {
        setError(
          "We support YouTube, TikTok, Instagram, Facebook, X (Twitter) and Pinterest links. Please use one of those.",
        );
        return;
      }

      setError(null);
      setAnalyzing(true);
      setResult(null);
      setJobs({});

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: normalized }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error ?? "Could not analyse that link.");
        }
        if (!mounted.current) return;
        setUrl(normalized);
        setResult(data as AnalyzeResult);
        refreshHistory();
      } catch (err) {
        if (mounted.current) setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        if (mounted.current) setAnalyzing(false);
      }
    },
    [url, refreshHistory],
  );

  const triggerFile = useCallback((jobId: string) => {
    const anchor = document.createElement("a");
    anchor.href = `/api/download/file?id=${encodeURIComponent(jobId)}`;
    anchor.setAttribute("download", "");
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }, []);

  const pollJob = useCallback(
    async (jobId: string, key: string, historyId: string | null) => {
      for (let attempt = 0; attempt < 1500; attempt += 1) {
        await sleep(850);
        if (!mounted.current) return;
        try {
          const res = await fetch(
            `/api/download/status?id=${encodeURIComponent(jobId)}${historyId ? `&historyId=${encodeURIComponent(historyId)}` : ""}`,
            { cache: "no-store" },
          );
          const data = await res.json().catch(() => null);
          if (!data?.ok) {
            updateJob(key, { status: "error", error: "Lost track of this download." });
            return;
          }
          const job = data.job;
          updateJob(key, {
            jobId,
            status: job.status,
            progress: job.progress ?? 0,
            speed: job.speed ?? null,
            eta: job.eta ?? null,
            phase: job.phase ?? "Working…",
            filename: job.filename ?? null,
            error: job.error ?? null,
          });
          if (job.status === "done") {
            triggerFile(jobId);
            updateJob(key, { status: "done", progress: 100, phase: "Ready" });
            setToast({
              kind: "success",
              text: "File ready! If it didn't start automatically, tap the green “Save” button.",
            });
            refreshHistory();
            return;
          }
          if (job.status === "error") {
            updateJob(key, { status: "error", error: job.error ?? "Download failed." });
            setToast({ kind: "error", text: job.error ?? "Download failed." });
            refreshHistory();
            return;
          }
        } catch {
          /* transient network hiccup — keep polling */
        }
      }
      updateJob(key, { status: "error", error: "Timed out waiting for the download to finish." });
    },
    [refreshHistory, triggerFile, updateJob],
  );

  const downloadsAvailable =
    result?.capabilities?.download ?? (engineOnline && Boolean(result?.capabilities?.ytdlp));

  const startDownload = useCallback(
    async (format: MediaFormat) => {
      if (!result) return;
      if (!downloadsAvailable) {
        setToast({
          kind: "error",
          text: "Server-side downloads are disabled in this deployment. Run the Docker image to enable them.",
        });
        return;
      }
      const key = format.id;
      updateJob(key, {
        jobId: null,
        status: "running",
        progress: 0,
        speed: null,
        eta: null,
        phase: "Preparing…",
        error: null,
        filename: null,
      });
      try {
        const res = await fetch("/api/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: result.url,
            selector: format.selector,
            title: result.title,
            needsMerge: format.needsMerge,
            toMp3: format.id === "a-mp3",
            height: format.height,
            quality: format.label,
            historyId: result.historyId,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) throw new Error(data?.error ?? "Could not start this download.");
        await pollJob(data.job.id as string, key, result.historyId);
      } catch (err) {
        updateJob(key, {
          status: "error",
          error: err instanceof Error ? err.message : "Could not start this download.",
        });
      }
    },
    [downloadsAvailable, pollJob, result, updateJob],
  );

  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        setError(null);
      }
    } catch {
      inputRef.current?.focus();
      setError("Your browser blocked clipboard access — press Ctrl/⌘ + V in the box.");
    }
  }, []);

  const removeHistory = useCallback(
    async (id: string) => {
      setHistory((prev) => prev.filter((item) => item.id !== id));
      await fetch(`/api/history/${id}`, { method: "DELETE" }).catch(() => null);
      refreshHistory();
    },
    [refreshHistory],
  );

  const clearHistory = useCallback(async () => {
    setHistory([]);
    setStats({ total: 0, completed: 0, bytes: 0 });
    await fetch("/api/history", { method: "DELETE" }).catch(() => null);
  }, []);

  const reopen = useCallback(
    (item: HistoryItem) => {
      setUrl(item.url);
      inputRef.current?.focus();
      handleAnalyze(item.url);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [handleAnalyze],
  );

  const videoFormats = result?.formats.filter((f) => f.kind === "video") ?? [];
  const audioFormats = result?.formats.filter((f) => f.kind === "audio") ?? [];

  const modeNotice = serverless
    ? {
        title: "Metadata mode",
        body:
          "This deployment runs on serverless hosting, which cannot run yt-dlp + ffmpeg. You can inspect every available quality and file size here; to save the file, deploy the included Dockerfile on a container host (Railway, Render, Fly.io).",
      }
    : !engineOnline
      ? {
          title: "Engine warming up",
          body:
            "The download engine is being installed on this server. You can browse formats now — downloads unlock automatically once it is ready.",
        }
      : null;

  return (
    <div className="w-full">
      {/* ---------------- input ---------------- */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleAnalyze();
        }}
        className="panel relative z-10 p-2.5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] sm:p-3"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="link-input flex flex-1 items-center gap-3 rounded-xl px-3 py-2.5 sm:px-4">
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04]"
              style={detected ? { color: detected.color, borderColor: `${detected.color}55` } : undefined}
            >
              {analyzing ? (
                <Spinner className="h-4 w-4 text-volt-500" />
              ) : detected ? (
                <PlatformIcon id={detected.id} size={18} />
              ) : (
                <TbLink size={18} className="text-mist-500" />
              )}
            </span>

            <input
              ref={inputRef}
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                if (error) setError(null);
              }}
              spellCheck={false}
              autoComplete="off"
              placeholder="Paste a YouTube, TikTok, Instagram, Facebook, X or Pinterest link…"
              className="w-full min-w-0 flex-1 bg-transparent py-1 font-mono text-[13px] text-mist-100 placeholder:text-mist-500 focus:outline-none sm:text-sm"
            />

            {url ? (
              <button
                type="button"
                onClick={() => {
                  setUrl("");
                  setResult(null);
                  setError(null);
                  inputRef.current?.focus();
                }}
                className="rounded-md p-1.5 text-mist-500 transition hover:bg-white/5 hover:text-white"
                aria-label="Clear link"
              >
                <TbX size={16} />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => void handlePaste()}
              className="btn-ghost hidden shrink-0 items-center gap-1.5 px-2.5 py-1.5 text-xs sm:inline-flex"
            >
              <TbClipboard size={14} />
              Paste
            </button>
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-5 py-3.5 text-sm sm:px-6"
          >
            {analyzing ? <Spinner className="h-4 w-4" /> : <TbArrowDown size={17} />}
            {analyzing ? "Reading streams…" : "Get download options"}
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {PLATFORMS.map((platform) => {
              const active = detected?.id === platform.id;
              return (
                <span
                  key={platform.id}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition ${
                    active
                      ? "border-white/20 bg-white/[0.09] text-white"
                      : "border-white/[0.07] bg-white/[0.02] text-mist-500"
                  }`}
                  style={active ? { borderColor: `${platform.color}66`, color: platform.color } : undefined}
                >
                  <PlatformIcon id={platform.id} size={12} />
                  {platform.name}
                </span>
              );
            })}
          </div>
          <span className="hidden font-mono text-[10px] uppercase tracking-wider text-mist-500 sm:block">
            press enter ↵ to analyse
          </span>
        </div>
      </form>

      {error ? (
        <div className="panel-flat mt-4 flex items-start gap-3 border-red-500/30 bg-red-500/[0.07] p-4 text-sm text-red-200">
          <TbAlertTriangle size={18} className="mt-0.5 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* ---------------- analysing skeleton ---------------- */}
      {analyzing ? (
        <div className="panel rise mt-6 p-5">
          <div className="flex gap-4">
            <div className="shimmer h-28 w-44 shrink-0 rounded-xl bg-white/[0.05]" />
            <div className="flex-1 space-y-3 py-1">
              <div className="shimmer h-4 w-3/4 rounded bg-white/[0.05]" />
              <div className="shimmer h-3 w-1/2 rounded bg-white/[0.05]" />
              <div className="shimmer h-3 w-1/3 rounded bg-white/[0.05]" />
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="shimmer h-20 rounded-xl bg-white/[0.05]" />
            ))}
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs text-mist-500">
            <Spinner className="h-3.5 w-3.5" /> Contacting the source and listing every available stream…
          </p>
        </div>
      ) : null}

      {/* ---------------- result ---------------- */}
      {result && !analyzing ? (
        <div className="panel rise mt-6 overflow-hidden">
          <div className="flex flex-col gap-5 border-b border-white/[0.07] p-5 sm:flex-row sm:p-6">
            <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-ink-800 sm:h-32 sm:w-56">
              {result.thumbnail ? (
                <img
                  src={result.thumbnail}
                  alt=""
                  className="h-full w-full object-cover"
                  loading="lazy"
                  onError={(event) => {
                    (event.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="grid h-full w-full place-items-center text-mist-500">
                  <TbPlayerPlay size={26} />
                </div>
              )}
              {result.duration ? (
                <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[11px] text-white">
                  {formatDuration(result.duration)}
                </span>
              ) : null}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    color: result.platform.color,
                    borderColor: `${result.platform.color}44`,
                    background: `${result.platform.color}14`,
                  }}
                >
                  <PlatformIcon id={result.platform.id} size={12} />
                  {result.platform.name}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-mist-400">
                  {result.formats.length} format{result.formats.length === 1 ? "" : "s"} found
                </span>
              </div>

              <h3 className="mt-3 line-clamp-2 font-display text-lg font-semibold leading-snug text-white sm:text-xl">
                {result.title}
              </h3>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-mist-400">
                {result.author ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-volt-500" />
                    {result.author}
                  </span>
                ) : null}
                {result.viewCount ? (
                  <span className="inline-flex items-center gap-1.5">
                    <TbEye size={13} /> {formatCount(result.viewCount)} views
                  </span>
                ) : null}
                {result.duration ? (
                  <span className="inline-flex items-center gap-1.5">
                    <TbClock size={13} /> {formatDuration(result.duration)}
                  </span>
                ) : null}
                {result.uploadDate ? <span className="font-mono">{result.uploadDate}</span> : null}
              </div>

              {result.warning ? (
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] p-3 text-xs leading-relaxed text-amber-200">
                  <TbAlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
                  <span>{result.warning}</span>
                </div>
              ) : null}
            </div>
          </div>

          {modeNotice ? (
            <div className="mx-5 mt-5 flex items-start gap-2.5 rounded-lg border border-azure-500/25 bg-azure-500/[0.07] p-3 text-xs leading-relaxed text-azure-400 sm:mx-6 sm:mt-6">
              <TbAlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                <strong className="font-semibold text-white">{modeNotice.title}.</strong> {modeNotice.body}
              </span>
            </div>
          ) : null}

          {videoFormats.length > 0 || audioFormats.length > 0 ? (
            <div className="p-5 sm:p-6">
              {videoFormats.length > 0 ? (
                <>
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-mist-300">
                      Video · MP4
                    </h4>
                    <span className="text-[11px] text-mist-500">file size is an estimate</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {videoFormats.map((format) => (
                      <FormatButton
                        key={format.id}
                        format={format}
                        job={jobs[format.id]}
                        disabled={!downloadsAvailable}
                        onDownload={() => void startDownload(format)}
                      />
                    ))}
                  </div>
                </>
              ) : null}

              {audioFormats.length > 0 ? (
                <>
                  <h4 className="mt-6 font-display text-sm font-semibold uppercase tracking-wider text-mist-300">
                    Audio only
                  </h4>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {audioFormats.map((format) => (
                      <FormatButton
                        key={format.id}
                        format={format}
                        job={jobs[format.id]}
                        disabled={!downloadsAvailable}
                        onDownload={() => void startDownload(format)}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : (
            <div className="p-6 text-center">
              <p className="text-sm text-mist-400">
                No downloadable streams were exposed for this link. It may be private, age-restricted,
                region-locked, or the platform is rate limiting us right now.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button type="button" onClick={() => void handleAnalyze()} className="btn-ghost inline-flex items-center gap-2 px-4 py-2 text-sm">
                  <TbRefresh size={15} /> Try again
                </button>
                <a href={result.url} target="_blank" rel="noreferrer" className="btn-ghost inline-flex items-center gap-2 px-4 py-2 text-sm">
                  <TbExternalLink size={15} /> Open original
                </a>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-5 py-4 sm:px-6">
            <p className="truncate font-mono text-[11px] text-mist-500">{result.url}</p>
            <div className="flex items-center gap-2">
              <a href={result.url} target="_blank" rel="noreferrer" className="btn-ghost inline-flex items-center gap-2 px-3 py-2 text-xs">
                <TbExternalLink size={14} /> Source page
              </a>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setUrl("");
                  inputRef.current?.focus();
                }}
                className="btn-ghost inline-flex items-center gap-2 px-3 py-2 text-xs"
              >
                <TbLink size={14} /> New link
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ---------------- history ---------------- */}
      <HistoryPanel
        history={history}
        stats={stats}
        onReopen={reopen}
        onDelete={(id) => void removeHistory(id)}
        onClear={() => void clearHistory()}
      />

      {/* ---------------- toast ---------------- */}
      {toast ? (
        <div
          className={`fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl ${
            toast.kind === "success"
              ? "border-volt-500/35 bg-ink-850/95 text-volt-400"
              : "border-red-500/35 bg-ink-850/95 text-red-300"
          }`}
        >
          {toast.kind === "success" ? <TbCircleCheck size={17} /> : <TbAlertTriangle size={17} />}
          <span className="text-mist-100">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded-md p-1 text-mist-500 transition hover:bg-white/10 hover:text-white"
            aria-label="Dismiss"
          >
            <TbX size={14} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function FormatButton({
  format,
  job,
  disabled = false,
  onDownload,
}: {
  format: MediaFormat;
  job?: JobState;
  disabled?: boolean;
  onDownload: () => void;
}) {
  const state = job ?? EMPTY_JOB;
  const running = state.status === "running";
  const done = state.status === "done";
  const failed = state.status === "error";

  return (
    <div
      className={`format-btn relative flex flex-col justify-between overflow-hidden p-3.5 ${
        done ? "border-volt-500/40 bg-volt-500/[0.07]" : ""
      } ${failed ? "border-red-500/40 bg-red-500/[0.06]" : ""}`}
    >
      <button
        type="button"
        onClick={onDownload}
        disabled={running || disabled}
        title={disabled ? "Server-side downloads are unavailable in this deployment" : undefined}
        className={`flex w-full items-start justify-between gap-2 text-left ${
          disabled ? "cursor-not-allowed opacity-60" : ""
        }`}
      >
        <span className="min-w-0">
          <span className="flex items-baseline gap-1.5">
            <span className={`font-display text-xl font-bold ${done ? "text-volt-500" : "text-white"}`}>
              {format.label}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-mist-500">
              .{format.ext}
            </span>
          </span>
          <span className="mt-1 block truncate font-mono text-[11px] text-mist-400">
            {format.resolution}
            {format.fps ? ` · ${format.fps}fps` : ""}
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-mist-500">
            {format.fileSize ? `≈ ${formatBytes(format.fileSize)}` : "size varies"}
          </span>
        </span>

        <span
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${
            done
              ? "border-volt-500/40 bg-volt-500/15 text-volt-500"
              : failed
                ? "border-red-500/40 bg-red-500/10 text-red-400"
                : "border-white/10 bg-white/[0.04] text-mist-300"
          }`}
        >
          {running ? (
            <Spinner className="h-4 w-4 text-volt-500" />
          ) : done ? (
            <TbCheck size={16} />
          ) : failed ? (
            <TbAlertTriangle size={16} />
          ) : format.kind === "audio" ? (
            <TbMusic size={16} />
          ) : (
            <TbDownload size={16} />
          )}
        </span>
      </button>

      {format.note ? (
        <span className="mt-2 block text-[10px] leading-snug text-mist-500">{format.note}</span>
      ) : null}

      {running ? (
        <div className="mt-2.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div className="progress-bar h-full rounded-full" style={{ width: `${Math.max(3, state.progress)}%` }} />
          </div>
          <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-mist-400">
            <span className="truncate">{state.phase}</span>
            <span className="tabular shrink-0">
              {state.progress.toFixed(0)}%{state.speed ? ` · ${state.speed}` : ""}
            </span>
          </div>
        </div>
      ) : null}

      {done && state.jobId ? (
        <div className="mt-2.5">
          <a
            href={`/api/download/file?id=${encodeURIComponent(state.jobId)}`}
            target="_blank"
            rel="noopener"
            download={state.filename ?? true}
            className="btn-primary flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs"
          >
            <TbDownload size={14} />
            Save {format.kind === "audio" ? format.ext.toUpperCase() : "MP4"}
          </a>
          {state.filename ? (
            <p className="mt-1.5 truncate text-[10px] text-mist-500" title={state.filename}>
              {state.filename}
            </p>
          ) : null}
        </div>
      ) : null}

      {failed ? (
        <div className="mt-2">
          <p className="line-clamp-2 text-[11px] leading-snug text-red-300">{state.error}</p>
          <button
            type="button"
            onClick={onDownload}
            className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-mist-300 transition hover:text-white"
          >
            <TbRefresh size={12} /> Retry
          </button>
        </div>
      ) : null}
    </div>
  );
}

function HistoryPanel({
  history,
  stats,
  onReopen,
  onDelete,
  onClear,
}: {
  history: HistoryItem[];
  stats: Stats;
  onReopen: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}) {
  const now = useNow();

  if (history.length === 0 && stats.total === 0) return null;

  return (
    <section className="panel mt-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-wider text-mist-300">
          <TbHistory size={16} className="text-volt-500" /> Your recent links
        </h4>
        <div className="flex items-center gap-4 font-mono text-[11px] text-mist-500">
          <span className="tabular">{stats.total} analysed</span>
          <span className="tabular">{stats.completed} completed</span>
          <span className="tabular">{formatBytes(stats.bytes)} served</span>
          {history.length > 0 ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-mist-400 transition hover:border-red-500/40 hover:text-red-300"
            >
              <TbTrash size={12} /> Clear all
            </button>
          ) : null}
        </div>
      </div>

      {history.length === 0 ? (
        <p className="mt-4 text-sm text-mist-500">Nothing here yet — analyse a link and it will show up.</p>
      ) : (
        <ul className="mt-4 divide-y divide-white/[0.06]">
          {history.map((item) => {
            const meta = platformMeta(item.platform);
            const tone =
              item.status === "completed"
                ? "text-volt-500 border-volt-500/30 bg-volt-500/10"
                : item.status === "failed"
                  ? "text-red-300 border-red-500/30 bg-red-500/10"
                  : item.status === "downloading"
                    ? "text-azure-400 border-azure-400/30 bg-azure-400/10"
                    : "text-mist-400 border-white/10 bg-white/[0.04]";
            const label =
              item.status === "completed"
                ? "downloaded"
                : item.status === "failed"
                  ? "failed"
                  : item.status === "downloading"
                    ? "downloading"
                    : "analysed";
            return (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div className="h-11 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-ink-800">
                  {item.thumbnail ? (
                    <img
                      src={item.thumbnail}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                      onError={(event) => {
                        (event.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-mist-500">
                      <PlatformIcon id={item.platform} size={16} />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-mist-100">{item.title ?? item.url}</p>
                  <p className="mt-0.5 flex items-center gap-2 truncate text-[11px] text-mist-500">
                    <span style={{ color: meta?.color }} className="inline-flex items-center gap-1">
                      <PlatformIcon id={item.platform} size={11} />
                      {meta?.name ?? item.platform}
                    </span>
                    {item.quality ? <span className="font-mono">{item.quality}</span> : null}
                    {item.fileSize ? <span className="tabular font-mono">{formatBytes(item.fileSize)}</span> : null}
                    {now !== null ? (
                      <span>{timeAgo(item.createdAt, now)}</span>
                    ) : (
                      // Server render: stable, locale-independent, hydration-safe.
                      <span>{item.createdAt.slice(0, 10)}</span>
                    )}
                  </p>
                </div>

                <span className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider sm:block ${tone}`}>
                  {label}
                </span>

                <button
                  type="button"
                  onClick={() => onReopen(item)}
                  className="btn-ghost shrink-0 rounded-lg p-2 text-mist-400"
                  aria-label="Open again"
                  title="Open again"
                >
                  <TbRefresh size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="btn-ghost shrink-0 rounded-lg p-2 text-mist-400"
                  aria-label="Delete"
                  title="Delete"
                >
                  <TbTrash size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
