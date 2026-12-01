"use client";

import { useState } from "react";
import {
  TbArrowDown,
  TbCheck,
  TbChevronDown,
  TbClock,
  TbDeviceMobile,
  TbDownload,
  TbMusic,
  TbShieldLock,
  TbSparkles,
  TbWorld,
  TbBolt,
} from "react-icons/tb";
import { PLATFORMS } from "@/lib/platforms";
import { Logo, PlatformIcon } from "@/components/icons";

function SectionHeading({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-volt-500">
        {eyebrow}
      </span>
      <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h2>
      {sub ? <p className="mt-3 text-sm leading-relaxed text-mist-400 sm:text-base">{sub}</p> : null}
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-ink-900/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a href="#downloader" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-lg font-bold tracking-tight text-white">
            Vid<span className="text-volt-500">Grab</span>
          </span>
          <span className="ml-1 hidden rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-mist-400 sm:inline">
            pro
          </span>
        </a>

        <nav className="hidden items-center gap-7 text-sm text-mist-400 md:flex">
          <a className="transition hover:text-white" href="#platforms">
            Platforms
          </a>
          <a className="transition hover:text-white" href="#how">
            How it works
          </a>
          <a className="transition hover:text-white" href="#quality">
            Quality
          </a>
          <a className="transition hover:text-white" href="#faq">
            FAQ
          </a>
        </nav>

        <a
          href="#downloader"
          className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm"
        >
          <TbDownload size={16} />
          Start download
        </a>
      </div>
    </header>
  );
}

export function TrustRow() {
  const items = [
    { icon: TbSparkles, label: "No watermark" },
    { icon: TbShieldLock, label: "No sign-up" },
    { icon: TbDeviceMobile, label: "Works on mobile" },
    { icon: TbMusic, label: "MP3 audio export" },
  ];
  return (
    <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
      {items.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-2 text-sm text-mist-400">
          <Icon size={16} className="text-volt-500" />
          {label}
        </li>
      ))}
    </ul>
  );
}

export function PlatformGrid() {
  const maxQuality: Record<string, string> = {
    youtube: "Up to 4K · 2160p",
    tiktok: "Up to 1080p",
    instagram: "Up to 1080p",
    facebook: "HD · best source",
    twitter: "Up to 1080p",
    pinterest: "Up to 1080p",
  };

  return (
    <section id="platforms" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading
        eyebrow="Supported platforms"
        title="One box, six platforms"
        sub="Paste the link straight from the share button — mobile short links (youtu.be, vm.tiktok.com, pin.it, fb.watch) work too."
      />
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PLATFORMS.map((platform) => (
          <article
            key={platform.id}
            className="panel group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1"
            style={{ boxShadow: `0 0 0 0 ${platform.glow}` }}
          >
            <div
              className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 blur-2xl transition duration-500 group-hover:opacity-100"
              style={{ background: platform.glow }}
            />
            <div className="flex items-start justify-between">
              <span
                className="grid h-11 w-11 place-items-center rounded-xl border border-white/10"
                style={{ background: `${platform.color}1f`, color: platform.color }}
              >
                <PlatformIcon id={platform.id} size={22} />
              </span>
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-mist-400">
                {maxQuality[platform.id]}
              </span>
            </div>
            <h3 className="mt-4 font-display text-lg font-semibold text-white">{platform.name}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-mist-400">{platform.blurb}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function HowItWorks() {
  const steps = [
    {
      n: "01",
      icon: TbWorld,
      title: "Copy the video link",
      body: "Grab the share URL from YouTube, TikTok, Instagram, Facebook, X or Pinterest — long or short form, both work.",
    },
    {
      n: "02",
      icon: TbBolt,
      title: "We read the streams",
      body: "Our engine inspects every available rendition and lists real resolutions with file sizes — 4K, 1440p, 1080p, 720p and audio.",
    },
    {
      n: "03",
      icon: TbArrowDown,
      title: "Pick a quality & save",
      body: "Choose MP4 or MP3. We fetch the file on our server, merge video + audio when needed, then hand it to your browser.",
    },
  ];

  return (
    <section id="how" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading
        eyebrow="How it works"
        title="Three steps, zero installs"
        sub="No extension, no desktop app, no account. Everything runs in the browser against our own download engine."
      />
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {steps.map((step) => (
          <div key={step.n} className="panel-flat relative p-6">
            <div className="flex items-center justify-between">
              <span className="font-display text-4xl font-bold text-white/10">{step.n}</span>
              <span className="grid h-10 w-10 place-items-center rounded-lg border border-volt-500/25 bg-volt-500/10 text-volt-500">
                <step.icon size={18} />
              </span>
            </div>
            <h3 className="mt-5 font-display text-lg font-semibold text-white">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-mist-400">{step.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function QualityShowcase() {
  const tiers = [
    { label: "4K", res: "3840 × 2160", note: "YouTube only", hot: true },
    { label: "2K", res: "2560 × 1440", note: "YouTube only", hot: false },
    { label: "1080p", res: "1920 × 1080", note: "All platforms", hot: true },
    { label: "720p", res: "1280 × 720", note: "All platforms", hot: false },
    { label: "480p", res: "854 × 480", note: "Smaller files", hot: false },
    { label: "MP3", res: "320 kbps audio", note: "Sound only", hot: false },
  ];

  return (
    <section id="quality" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading
        eyebrow="Output formats"
        title="Every quality the source offers"
        sub="We never fake a resolution. If the uploader published 4K, you get the real 4K stream — merged with the best audio track into a single MP4."
      />
      <div className="mt-12 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiers.map((tier) => (
          <div
            key={tier.label}
            className={`panel-flat p-4 text-center ${tier.hot ? "border-volt-500/35 bg-volt-500/[0.06]" : ""}`}
          >
            <div className={`font-display text-2xl font-bold ${tier.hot ? "text-volt-500" : "text-white"}`}>
              {tier.label}
            </div>
            <div className="mt-1 font-mono text-[11px] text-mist-400">{tier.res}</div>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-mist-400">
              <TbClock size={11} />
              {tier.note}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const FAQS = [
  {
    q: "Is it really free?",
    a: "Yes. Every quality level — including 4K — is free, with no account, no trial timer and no watermark burned into the file.",
  },
  {
    q: "Which links can I paste?",
    a: "YouTube (videos, Shorts, Music), TikTok, Instagram (Reels & posts), Facebook (public videos and reels), X / Twitter and Pinterest video pins. Short links like youtu.be, vm.tiktok.com, pin.it and fb.watch are supported.",
  },
  {
    q: "How do I get a real 4K download?",
    a: "Paste a YouTube link that has a 2160p rendition, then press the 4K button. We download the best video stream and the best audio stream separately and merge them with FFmpeg on our server, so you receive one ready-to-play MP4.",
  },
  {
    q: "Can I save just the audio?",
    a: "Yes — every analysis includes the original audio stream and an MP3 option converted at the best available bitrate. Great for podcasts, lectures and soundtracks.",
  },
  {
    q: "Why does a link sometimes fail?",
    a: "Private, deleted, age-restricted or region-locked content cannot be fetched — the source simply refuses to serve it. Rate limits on very busy platforms can also cause a temporary failure; retrying usually works.",
  },
  {
    q: "Is my data stored?",
    a: "Only the links you analyse are kept in this site's own history table so you can reopen a download later. You can delete a single entry or wipe the whole history at any time from the panel below the downloader.",
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="relative mx-auto max-w-3xl scroll-mt-24 px-4 py-20 sm:px-6">
      <SectionHeading eyebrow="FAQ" title="Questions, answered" />
      <div className="mt-10 space-y-3">
        {FAQS.map((item, index) => {
          const isOpen = open === index;
          return (
            <div key={item.q} className="panel-flat overflow-hidden">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : index)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <span className="font-display text-[15px] font-semibold text-white">{item.q}</span>
                <TbChevronDown
                  size={18}
                  className={`shrink-0 text-mist-400 transition-transform duration-300 ${isOpen ? "rotate-180 text-volt-500" : ""}`}
                />
              </button>
              <div
                className="grid transition-all duration-300 ease-out"
                style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
              >
                <div className="overflow-hidden">
                  <p className="px-5 pb-5 text-sm leading-relaxed text-mist-400">{item.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CheckItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-sm text-mist-300">
      <TbCheck size={16} className="mt-0.5 shrink-0 text-volt-500" />
      <span>{children}</span>
      {children ? null : null}
    </li>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative z-10 mt-10 border-t border-white/[0.07] bg-ink-950/60">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <Logo />
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Vid<span className="text-volt-500">Grab</span>
              </span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-mist-400">
              A universal video downloader for YouTube, TikTok, Instagram, Facebook, X and Pinterest.
              Built for creators, editors and students who need the original file — not a screen recording.
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-mist-300">Product</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-mist-400">
              <li><a className="transition hover:text-white" href="#downloader">Downloader</a></li>
              <li><a className="transition hover:text-white" href="#platforms">Supported platforms</a></li>
              <li><a className="transition hover:text-white" href="#quality">Quality & formats</a></li>
              <li><a className="transition hover:text-white" href="#faq">FAQ</a></li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-mist-300">Good to know</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-mist-400">
              <li>No watermark, ever</li>
              <li>Files served over HTTPS</li>
              <li>Delete history any time</li>
              <li>Respect creator rights</li>
            </ul>
          </div>
        </div>

        <div className="mt-12 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 text-xs leading-relaxed text-mist-500">
          <strong className="text-mist-300">Disclaimer:</strong> VidGrab is a technical tool. Only download
          videos you own, that are in the public domain, or that the creator has licensed for reuse. You are
          responsible for complying with each platform&apos;s terms of service and with copyright law in your country.
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-white/[0.07] pt-6 text-xs text-mist-500 sm:flex-row">
          <span>© {new Date().getFullYear()} VidGrab. All rights reserved.</span>
          <span className="font-mono">engine: yt-dlp + ffmpeg · streams merged server-side</span>
        </div>
      </div>
    </footer>
  );
}
