import { spawn } from "node:child_process";
import { chmodSync, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir, arch } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

/**
 * Self-provisioning download engine.
 * The server may start in a fresh container with no yt-dlp / ffmpeg installed,
 * so we locate them on PATH or download portable builds into a cache folder.
 */

export type YtDlpBin = { cmd: string; prefix: string[] };
export type Engine = { ytdlp: YtDlpBin | null; ffmpeg: string | null; error: string | null };

const YTDLP_ZIPAPP = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp";
const YTDLP_STANDALONE =
  arch() === "arm64"
    ? "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux_aarch64"
    : "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux";
const FFMPEG_GZ =
  arch() === "arm64"
    ? "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-arm64.gz"
    : "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-linux-x64.gz";

const g = globalThis as typeof globalThis & {
  __vgEngine?: Engine;
  __vgEnginePromise?: Promise<Engine>;
};

function engineDir(): string {
  const candidates = [
    process.env.ENGINE_DIR,
    path.join(/* turbopackIgnore: true */ process.cwd(), ".engine"),
    path.join(homedir(), ".cache", "vidgrab-engine"),
    path.join(tmpdir(), "vidgrab-engine"),
  ].filter((p): p is string => Boolean(p));
  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true });
      return dir;
    } catch {
      /* try next */
    }
  }
  return tmpdir();
}

function probe(cmd: string, args: string[], timeoutMs = 30_000): Promise<boolean> {
  return new Promise((resolve) => {
    let out = "";
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(ok);
    };
    let child;
    try {
      child = spawn(/* turbopackIgnore: true */ cmd, args, { stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      resolve(false);
      return;
    }
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(false);
    }, timeoutMs);
    child.stdout?.on("data", (c: Buffer) => {
      out += c.toString();
    });
    child.on("error", () => finish(false));
    child.on("close", (code) => finish(code === 0 && out.trim().length > 0));
  });
}

const INSTALL_TIMEOUT_MS = 120_000;

async function download(url: string, dest: string, gunzip = false): Promise<void> {
  const tmp = `${dest}.download`;
  rmSync(tmp, { force: true });
  // Never let a slow mirror hang boot forever.
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(INSTALL_TIMEOUT_MS),
  });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`);
  const body = Readable.fromWeb(res.body as unknown as import("node:stream/web").ReadableStream);
  if (gunzip) await pipeline(body, createGunzip(), createWriteStream(tmp));
  else await pipeline(body, createWriteStream(tmp));
  chmodSync(tmp, 0o755);
  renameSync(tmp, dest);
}

const usable = (file: string) => existsSync(file) && statSync(file).size > 100_000;

async function findYtDlp(dir: string, hasPython: boolean): Promise<YtDlpBin | null> {
  const fixed: YtDlpBin[] = [];
  if (process.env.YTDLP_PATH) fixed.push({ cmd: process.env.YTDLP_PATH, prefix: [] });
  fixed.push({ cmd: "yt-dlp", prefix: [] }, { cmd: "python3", prefix: ["-m", "yt_dlp"] });

  const zipapp = path.join(dir, "yt-dlp");
  const standalone = path.join(dir, "yt-dlp_linux");
  if (usable(zipapp) && hasPython) fixed.push({ cmd: "python3", prefix: [zipapp] });
  if (usable(standalone)) fixed.push({ cmd: standalone, prefix: [] });

  for (const c of fixed) {
    if (await probe(c.cmd, [...c.prefix, "--version"])) return c;
  }

  // Nothing found — download a portable build.
  if (hasPython) {
    try {
      await download(YTDLP_ZIPAPP, zipapp);
      const c = { cmd: "python3", prefix: [zipapp] };
      if (await probe(c.cmd, [...c.prefix, "--version"])) return c;
    } catch (e) {
      console.error("[engine] yt-dlp zipapp download failed:", e);
    }
  }
  try {
    await download(YTDLP_STANDALONE, standalone);
    if (await probe(standalone, ["--version"], 60_000)) return { cmd: standalone, prefix: [] };
  } catch (e) {
    console.error("[engine] yt-dlp standalone download failed:", e);
  }
  return null;
}

async function findFfmpeg(dir: string): Promise<string | null> {
  const cached = path.join(dir, "ffmpeg");
  const candidates = [
    process.env.FFMPEG_PATH,
    cached,
    "/usr/local/bin/ffmpeg",
    "/usr/bin/ffmpeg",
    "ffmpeg",
  ].filter((p): p is string => Boolean(p));
  for (const c of candidates) {
    if (c.includes("/") && !existsSync(c)) continue;
    if (await probe(c, ["-version"])) return c;
  }
  try {
    await download(FFMPEG_GZ, cached, true);
    if (await probe(cached, ["-version"])) return cached;
  } catch (e) {
    console.error("[engine] ffmpeg download failed:", e);
  }
  return null;
}

async function provision(): Promise<Engine> {
  const dir = engineDir();
  const hasPython = await probe("python3", ["--version"]);
  const [ytdlp, ffmpeg] = await Promise.all([findYtDlp(dir, hasPython), findFfmpeg(dir)]);
  const engine: Engine = {
    ytdlp,
    ffmpeg,
    error: ytdlp ? null : "Could not install the download engine (yt-dlp) on this server.",
  };
  console.log(
    `[engine] ready → yt-dlp: ${ytdlp ? [ytdlp.cmd, ...ytdlp.prefix].join(" ") : "MISSING"} | ffmpeg: ${ffmpeg ?? "MISSING"}`,
  );
  return engine;
}

/** Resolve (and if necessary install) the engine. Safe to call concurrently. */
export async function ensureEngine(): Promise<Engine> {
  if (g.__vgEngine?.ytdlp && g.__vgEngine.ffmpeg) return g.__vgEngine;
  if (!g.__vgEnginePromise) {
    g.__vgEnginePromise = provision()
      .then((engine) => {
        g.__vgEngine = engine;
        return engine;
      })
      .finally(() => {
        // allow a later retry if something was missing
        setTimeout(() => {
          if (!g.__vgEngine?.ytdlp || !g.__vgEngine?.ffmpeg) g.__vgEnginePromise = undefined;
        }, 15_000);
      });
  }
  return g.__vgEnginePromise;
}
