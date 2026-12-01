export type PlatformId =
  | "youtube"
  | "tiktok"
  | "instagram"
  | "facebook"
  | "twitter"
  | "pinterest";

export type PlatformInfo = {
  id: PlatformId;
  name: string;
  short: string;
  color: string;
  /** tailwind-friendly rgba glow color */
  glow: string;
  hosts: string[];
  blurb: string;
};

export const PLATFORMS: PlatformInfo[] = [
  {
    id: "youtube",
    name: "YouTube",
    short: "YT",
    color: "#FF0033",
    glow: "rgba(255,0,51,0.35)",
    hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "music.youtube.com", "youtube-nocookie.com"],
    blurb: "Videos, Shorts, music & full 4K remasters up to 2160p.",
  },
  {
    id: "tiktok",
    name: "TikTok",
    short: "TT",
    color: "#25F4EE",
    glow: "rgba(37,244,238,0.35)",
    hosts: ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
    blurb: "Watermark-free MP4 in 1080p plus the original sound as MP3.",
  },
  {
    id: "instagram",
    name: "Instagram",
    short: "IG",
    color: "#E1306C",
    glow: "rgba(225,48,108,0.35)",
    hosts: ["instagram.com", "www.instagram.com", "instagr.am", "ddinstagram.com"],
    blurb: "Reels, posts, IGTV and carousel videos without login.",
  },
  {
    id: "facebook",
    name: "Facebook",
    short: "FB",
    color: "#1877F2",
    glow: "rgba(24,119,242,0.35)",
    hosts: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch", "fb.com", "web.facebook.com"],
    blurb: "Public videos and reels in the best available quality (HD).",
  },
  {
    id: "twitter",
    name: "X / Twitter",
    short: "X",
    color: "#E7E9EA",
    glow: "rgba(231,233,234,0.25)",
    hosts: ["twitter.com", "www.twitter.com", "x.com", "mobile.twitter.com", "t.co"],
    blurb: "Tweets with video — pick 1080p or the highest bitrate source.",
  },
  {
    id: "pinterest",
    name: "Pinterest",
    short: "PIN",
    color: "#E60023",
    glow: "rgba(230,0,35,0.35)",
    hosts: ["pinterest.com", "www.pinterest.com", "pin.it", "pinterest.co.uk", "in.pinterest.com"],
    blurb: "Idea pins and video pins saved as clean MP4 files.",
  },
];

export const PLATFORM_MAP: Record<string, PlatformInfo> = Object.fromEntries(
  PLATFORMS.map((p) => [p.id, p]),
);

export function detectPlatform(rawUrl: string): PlatformInfo | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  for (const platform of PLATFORMS) {
    const normalized = platform.hosts.map((h) => h.toLowerCase().replace(/^www\./, ""));
    if (normalized.some((h) => host === h || host.endsWith(`.${h}`))) {
      return platform;
    }
  }
  return null;
}

export function isSupportedHost(rawUrl: string): boolean {
  return detectPlatform(rawUrl) !== null;
}

/**
 * Guard for anything that is handed to yt-dlp. A supported platform domain is not
 * enough: the host must not be an IP literal, loopback, private range or a
 * metadata endpoint, otherwise /api/download becomes an SSRF primitive.
 */
const BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?f[cd][0-9a-f]{2}:/i,
  /\.local$/i,
  /\.internal$/i,
  /metadata\./i,
];

export function isSafePublicUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") && !host.startsWith("[")) return false;
  if (BLOCKED_HOST_PATTERNS.some((re) => re.test(host))) return false;
  // Reject bare IPv4 literals outright — the allowlist below already requires a
  // known platform domain, so there is no legitimate use for an IP address.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  return true;
}

/** Only allow format selectors that yt-dlp understands. Prevents flag injection. */
const SELECTOR_RE = /^[A-Za-z0-9._*+:<>=\[\]?/-]{1,120}$/;

export function isSafeSelector(selector: string): boolean {
  if (!SELECTOR_RE.test(selector)) return false;
  // A leading dash would be parsed as a CLI option by yt-dlp.
  if (selector.startsWith("-")) return false;
  return true;
}

export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "—";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatCount(n: number | null | undefined): string | null {
  if (n === null || n === undefined) return null;
  const round = (value: number, digits: number) => {
    const numeric = Number(value.toFixed(digits));
    // 999_999 must not render as "1000K", and 9_999_999 must not render as "10.0M"
    if (numeric >= 1000) return String(Math.round(numeric));
    return String(numeric);
  };
  if (n >= 1_000_000) return `${round(n / 1_000_000, n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${round(n / 1_000, n >= 10_000 ? 0 : 1)}K`;
  return n.toString();
}
