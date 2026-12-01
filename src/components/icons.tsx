import type { IconType } from "react-icons";
import {
  SiFacebook,
  SiInstagram,
  SiPinterest,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";

export const PLATFORM_ICONS: Record<string, IconType> = {
  youtube: SiYoutube,
  tiktok: SiTiktok,
  instagram: SiInstagram,
  facebook: SiFacebook,
  twitter: SiX,
  pinterest: SiPinterest,
};

export function PlatformIcon({
  id,
  size = 20,
  className,
}: {
  id: string;
  size?: number;
  className?: string;
}) {
  const Icon = PLATFORM_ICONS[id] ?? SiYoutube;
  return <Icon size={size} className={className} aria-hidden />;
}

export function Logo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`${className} relative grid place-items-center rounded-xl border border-white/10 bg-ink-800 shadow-[0_0_28px_-10px_rgba(198,242,78,0.8)]`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <path
          d="M12 3v10m0 0-4.2-4.2M12 13l4.2-4.2"
          fill="none"
          stroke="#c6f24e"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="4.5" y="17.5" width="15" height="2.6" rx="1.3" fill="#c6f24e" />
      </svg>
    </span>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} spin`} aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" fill="none" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function QualityBadge({ height }: { height: number | null }) {
  if (!height) return null;
  return <span className="font-mono text-[10px] uppercase tracking-wider opacity-70">{height}p</span>;
}
