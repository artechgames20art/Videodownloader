import { describe, expect, it } from "vitest";
import { friendlyError, sanitizeFilename } from "@/lib/extractor";

describe("friendlyError", () => {
  it("maps the common yt-dlp failures to readable text", () => {
    expect(friendlyError("ERROR: Private video. Sign in if you've been granted access")).toContain(
      "private",
    );
    expect(friendlyError("ERROR: This video is age-restricted")).toContain("age-restricted");
    expect(friendlyError("ERROR: The uploader has not made this video available in your country")).toContain(
      "region-locked",
    );
    expect(friendlyError("ERROR: HTTP Error 429: Too Many Requests")).toContain("rate-limiting");
    expect(friendlyError("ERROR: Video unavailable")).toContain("unavailable");
    expect(friendlyError("ERROR: ffmpeg not found")).toContain("FFmpeg");
    expect(friendlyError("ERROR: Unsupported URL: https://x")).toContain("No downloadable video");
  });

  it("strips ANSI noise and returns empty for empty input", () => {
    expect(friendlyError("")).toBe("");
    expect(friendlyError("\u001b[31mERROR: Video unavailable\u001b[0m")).toContain("unavailable");
  });

  it("falls back to a trimmed message", () => {
    const message = friendlyError("ERROR: something totally unexpected happened here");
    expect(message.length).toBeGreaterThan(0);
    expect(message.length).toBeLessThanOrEqual(180);
  });
});

describe("sanitizeFilename", () => {
  it("removes path separators and reserved characters", () => {
    expect(sanitizeFilename("../../etc/passwd")).not.toContain("/");
    expect(sanitizeFilename("a\\b:c*d?e\"f<g>h|i")).not.toMatch(/[\\/:*?"<>|]/);
  });

  it("never returns an empty filename", () => {
    expect(sanitizeFilename("///")).toBe("video");
    expect(sanitizeFilename("   ")).toBe("video");
  });

  it("caps the length", () => {
    expect(sanitizeFilename("x".repeat(500)).length).toBeLessThanOrEqual(90);
  });
});
