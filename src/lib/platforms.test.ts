import { describe, expect, it } from "vitest";
import {
  detectPlatform,
  formatBytes,
  formatCount,
  formatDuration,
  isSafePublicUrl,
  isSafeSelector,
  normalizeUrl,
} from "@/lib/platforms";

describe("detectPlatform", () => {
  it("recognises every supported platform, including mobile hosts", () => {
    expect(detectPlatform("https://youtu.be/abc")?.id).toBe("youtube");
    expect(detectPlatform("https://m.youtube.com/watch?v=abc")?.id).toBe("youtube");
    expect(detectPlatform("https://vm.tiktok.com/abc")?.id).toBe("tiktok");
    expect(detectPlatform("https://www.instagram.com/reel/abc")?.id).toBe("instagram");
    expect(detectPlatform("https://fb.watch/abc")?.id).toBe("facebook");
    expect(detectPlatform("https://x.com/user/status/1")?.id).toBe("twitter");
    expect(detectPlatform("https://pin.it/abc")?.id).toBe("pinterest");
  });

  it("rejects unknown domains and garbage", () => {
    expect(detectPlatform("https://example.com/video")).toBeNull();
    expect(detectPlatform("not a url")).toBeNull();
  });

  it("does not match a lookalike domain", () => {
    expect(detectPlatform("https://youtube.com.evil.tld/watch?v=1")).toBeNull();
  });
});

describe("normalizeUrl", () => {
  it("adds a scheme when missing", () => {
    expect(normalizeUrl("youtu.be/abc")).toBe("https://youtu.be/abc");
  });

  it("rejects nonsense input", () => {
    expect(normalizeUrl("")).toBeNull();
    expect(normalizeUrl("   ")).toBeNull();
    expect(normalizeUrl("http://nodot")).toBeNull();
  });
});

describe("isSafePublicUrl", () => {
  it("allows normal public links", () => {
    expect(isSafePublicUrl("https://www.youtube.com/watch?v=abc")).toBe(true);
  });

  it("blocks internal hosts (SSRF guard)", () => {
    expect(isSafePublicUrl("http://127.0.0.1:5432/secret")).toBe(false);
    expect(isSafePublicUrl("http://localhost:3000/")).toBe(false);
    expect(isSafePublicUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isSafePublicUrl("http://10.0.0.5/")).toBe(false);
    expect(isSafePublicUrl("http://192.168.1.1/")).toBe(false);
    expect(isSafePublicUrl("http://[::1]/")).toBe(false);
    expect(isSafePublicUrl("http://service.internal/")).toBe(false);
    expect(isSafePublicUrl("http://8.8.8.8/")).toBe(false);
  });

  it("blocks non-http protocols", () => {
    expect(isSafePublicUrl("file:///etc/passwd")).toBe(false);
  });
});

describe("isSafeSelector", () => {
  it("accepts real yt-dlp selectors", () => {
    expect(isSafeSelector("137+140")).toBe(true);
    expect(isSafeSelector("bestvideo[height<=1080]+bestaudio")).toBe(true);
    expect(isSafeSelector("bv*+ba/b")).toBe(true);
    expect(isSafeSelector("bestaudio/best")).toBe(true);
  });

  it("rejects flag injection and shell-ish input", () => {
    expect(isSafeSelector("--version")).toBe(false);
    expect(isSafeSelector("-f best")).toBe(false);
    expect(isSafeSelector("best; rm -rf /")).toBe(false);
    expect(isSafeSelector("$(whoami)")).toBe(false);
    expect(isSafeSelector("best\n--output /etc/passwd")).toBe(false);
    expect(isSafeSelector("")).toBe(false);
  });
});

describe("formatBytes", () => {
  it("handles empty and small values", () => {
    expect(formatBytes(0)).toBe("—");
    expect(formatBytes(null)).toBe("—");
    expect(formatBytes(999)).toBe("999 B");
  });

  it("scales into larger units without overflowing GB", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1024 ** 3)).toBe("1.0 GB");
    expect(formatBytes(2 * 1024 ** 4)).toBe("2.0 TB");
  });
});

describe("formatCount", () => {
  it("never produces 1000K or 1000M", () => {
    expect(formatCount(999_999)).toBe("1000K");
    expect(formatCount(9_999_999)).toBe("10M");
  });

  it("formats common sizes", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(1_500)).toBe("1.5K");
    expect(formatCount(1_050_000)).toBe("1.1M");
    expect(formatCount(null)).toBeNull();
  });
});

describe("formatDuration", () => {
  it("formats mm:ss and h:mm:ss", () => {
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(0)).toBe("—");
  });
});
