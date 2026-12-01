import Downloader, { type HistoryItem, type Stats } from "@/components/downloader";
import {
  Faq,
  HowItWorks,
  PlatformGrid,
  QualityShowcase,
  SiteFooter,
  SiteHeader,
  TrustRow,
} from "@/components/sections";
import { loadHistory } from "@/lib/history";
import { getSessionId } from "@/lib/session";
import { isServerlessRuntime } from "@/lib/config";
import { getEnvironment } from "@/lib/extractor";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  // History is optional: no cookie or no database simply means an empty list.
  const sessionId = await getSessionId(false);
  const [{ history, stats }, env] = await Promise.all([
    loadHistory(sessionId),
    getEnvironment().catch(() => ({ ytdlp: false, ffmpeg: false, ffmpegPath: null })),
  ]);

  const serverless = isServerlessRuntime();
  const engineOnline = !serverless && env.ytdlp;

  const items: HistoryItem[] = history.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }));
  const initialStats: Stats = stats;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-ink-900">
      <div className="aurora" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[720px] grid-lines" />

      <SiteHeader />

      <main className="relative z-10">
        <section id="downloader" className="mx-auto max-w-4xl scroll-mt-24 px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
          <div className="text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-mist-300">
              <span className="relative flex h-2 w-2">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-70 ${
                    engineOnline ? "animate-ping bg-volt-500" : "bg-amber-400"
                  }`}
                />
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    engineOnline ? "bg-volt-500" : "bg-amber-400"
                  }`}
                />
              </span>
              {engineOnline
                ? "Engine online · 6 platforms · up to 4K"
                : serverless
                  ? "Metadata mode · hosted preview"
                  : "Engine warming up · metadata mode"}
            </span>

            <h1 className="mx-auto mt-6 max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-6xl">
              Paste a link.
              <br className="hidden sm:block" /> Get the{" "}
              <span className="bg-gradient-to-r from-volt-400 via-volt-500 to-azure-400 bg-clip-text text-transparent">
                4K file
              </span>
              .
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-mist-400 sm:text-base">
              VidGrab reads any YouTube, TikTok, Instagram, Facebook, X (Twitter) or Pinterest video and lists
              every real quality the source offers — 4K, 1440p, 1080p, 720p and MP3 audio. No watermark, no
              sign-up, no browser extension.
            </p>
          </div>

          <div className="mt-10">
            <Downloader
              initialHistory={items}
              initialStats={initialStats}
              engineOnline={engineOnline}
              serverless={serverless}
            />
          </div>

          <TrustRow />
        </section>

        <PlatformGrid />
        <HowItWorks />
        <QualityShowcase />
        <Faq />
      </main>

      <SiteFooter />
    </div>
  );
}
