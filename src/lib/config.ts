/**
 * Site identity. Change these to rebrand the whole app.
 */
export const SITE_NAME = "VidGrab";
export const SITE_TAGLINE = "Download videos in 4K from any platform";

/**
 * When the deployment is running on Vercel the download engine (yt-dlp + ffmpeg)
 * cannot run: there is no writable disk shared between requests, no ffmpeg binary
 * and functions are time limited. In that case the UI switches to "focus mode":
 * we hide the 4K / merge / MP3 affordances instead of promising files we cannot make.
 */
export function isServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL) || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}
