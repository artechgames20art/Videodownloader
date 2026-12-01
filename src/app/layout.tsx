import type { Metadata } from "next";
import type { ReactNode } from "react";
// Self-hosted variable fonts, bundled at build time. No <link> to
// fonts.googleapis.com means no third-party request per visit, no render-blocking
// stylesheet, no layout shift, and the build does not depend on network access.
import "@fontsource-variable/inter";
import "@fontsource-variable/sora";
import "@fontsource-variable/jetbrains-mono";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: `${SITE_NAME} — ${SITE_TAGLINE}`,
  description:
    "Paste a link from YouTube, TikTok, Instagram, Facebook, X (Twitter) or Pinterest and download the video in 4K, 1080p, 720p or as MP3. Free, fast, no watermark, no sign-up.",
  keywords: [
    "video downloader",
    "4k downloader",
    "youtube to mp4",
    "tiktok downloader",
    "instagram reels downloader",
    "pinterest video downloader",
    "facebook video downloader",
    "twitter video downloader",
  ],
  openGraph: {
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: "Download videos in 4K from six platforms. No watermark, no sign-up.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23080b12'/%3E%3Cpath d='M16 7v12m0 0-5-5m5 5 5-5' stroke='%23c6f24e' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' fill='none'/%3E%3Crect x='8' y='23' width='16' height='3' rx='1.5' fill='%23c6f24e'/%3E%3C/svg%3E"
        />
      </head>
      <body className="bg-ink-900 text-mist-100 antialiased">{children}</body>
    </html>
  );
}
