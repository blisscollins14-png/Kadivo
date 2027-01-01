import React, { useState } from 'react';
import type { StorePublic } from '../types';

export function KardivoLogo({ dark = false, size = 'md' }: { dark?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const iconSize = size === 'sm' ? 22 : size === 'lg' ? 32 : 26;
  const textClass =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  const color = dark ? 'text-white' : 'text-slate-900';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${color}`}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="6"
          fill={dark ? '#FFFFFF' : '#0B1220'}
        />
        <path
          d="M10 8V24M10 16L21.5 8M14.5 13L22 24"
          stroke={dark ? '#0B1220' : '#FFFFFF'}
          strokeWidth="2.4"
          strokeLinecap="square"
        />
        <rect x="20" y="7" width="3.5" height="3.5" fill="#B88A44" />
      </svg>
      <span className={`font-display font-bold tracking-[0.14em] ${textClass}`}>KARDIVO</span>
    </span>
  );
}

export function StoreBrandGlyph({ slug, className = 'w-8 h-8' }: { slug: string; className?: string }) {
  switch (slug) {
    case 'apple-gift-card':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="currentColor" aria-hidden="true">
          <path d="M21.4 17.2c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.8-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.5 0 2 .8 3.3.8 1.4 0 2.3-1.2 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4zM18.8 9.6c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.5-.7.8-1.2 2-1.1 3.2 1.2.1 2.3-.6 3-1.4z" />
        </svg>
      );
    case 'playstation':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
          <path d="M13 24V7l6.5 2.4c3.4 1.2 4.5 3.6 3.6 6.2-.9 2.7-3.4 3.4-6.4 2.3L13 16.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4.5 22.8c2.2 1.4 5.5 1.8 8.5.7M18.5 22.5c2.8 1.1 6.8 1.2 9-.3" strokeLinecap="round" />
        </svg>
      );
    case 'steam':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="20.5" cy="11.5" r="5" />
          <circle cx="20.5" cy="11.5" r="2" fill="currentColor" />
          <circle cx="11" cy="21" r="3.5" />
          <path d="M4 18.2l5.6 2.1M13.5 18.6l3.9-3.9" strokeLinecap="round" />
        </svg>
      );
    case 'amazon':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M6 19.5c5.8 4.4 14.2 4.4 20-.2" strokeLinecap="round" />
          <path d="M23.2 18.2l3.1 1-1.3 3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 11.5c1-1.8 3-2.5 5-2 2.4.6 3.4 2.2 3.4 4.8V18M19.4 14.2h-4.2c-2.2 0-3.5 1-3.5 2.4 0 1.4 1.3 2.4 3 2.4 2 0 3.7-1.1 4.7-2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'google-play':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M8 6.5v19l17-9.5L8 6.5z" strokeLinejoin="round" />
          <path d="M8 6.5l11 11.8M8 25.5l11-11.8" strokeLinecap="round" />
        </svg>
      );
    case 'razer-gold':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
          <polygon points="16,4 27,10.5 27,21.5 16,28 5,21.5 5,10.5" strokeLinejoin="round" />
          <polygon points="16,10 21.5,13.2 21.5,18.8 16,22 10.5,18.8 10.5,13.2" fill="currentColor" fillOpacity="0.22" strokeLinejoin="round" />
        </svg>
      );
    case 'xbox':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="16" cy="16" r="11" />
          <path d="M9.5 8.5c4.5 2.8 8.5 7.5 13 15M22.5 8.5c-4.5 2.8-8.5 7.5-13 15" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="4" y="8" width="24" height="16" rx="3" />
          <path d="M4 13h24" />
        </svg>
      );
  }
}

interface CardTheme {
  surface: string;
  bgGradient: string;
  accentBar: string;
  accentText: string;
  text: string;
  muted: string;
  subtitle: string;
  stageBg: string;
}

const BRAND_CARD_THEMES: Record<string, CardTheme> = {
  'apple-gift-card': {
    surface: 'from-zinc-100 via-white to-slate-200 border-slate-300/80',
    bgGradient: 'from-slate-100 via-white to-slate-200',
    accentBar: 'from-zinc-400 via-slate-800 to-zinc-500',
    accentText: 'text-slate-900',
    text: 'text-slate-900',
    muted: 'text-slate-500',
    subtitle: 'Apps · Music · iCloud · Devices',
    stageBg: 'bg-gradient-to-br from-slate-100 via-slate-50 to-zinc-200/70',
  },
  playstation: {
    surface: 'from-blue-700 via-blue-800 to-indigo-950 border-blue-500/40',
    bgGradient: 'from-blue-700 via-blue-800 to-slate-950',
    accentBar: 'from-sky-400 via-blue-300 to-indigo-400',
    accentText: 'text-sky-200',
    text: 'text-white',
    muted: 'text-blue-200/80',
    subtitle: 'PS Store · PS Plus · Games',
    stageBg: 'bg-gradient-to-br from-blue-50 via-slate-100 to-indigo-100/70',
  },
  steam: {
    surface: 'from-slate-900 via-[#1b2838] to-sky-950 border-sky-400/30',
    bgGradient: 'from-[#171a21] via-[#1b2838] to-[#2a475e]',
    accentBar: 'from-sky-400 via-cyan-300 to-blue-500',
    accentText: 'text-sky-300',
    text: 'text-white',
    muted: 'text-sky-100/75',
    subtitle: 'PC Wallet · Games · DLC',
    stageBg: 'bg-gradient-to-br from-slate-100 via-sky-50 to-slate-200/70',
  },
  amazon: {
    surface: 'from-neutral-900 via-stone-900 to-zinc-950 border-amber-400/40',
    bgGradient: 'from-[#232f3e] via-neutral-900 to-black',
    accentBar: 'from-amber-300 via-amber-400 to-orange-500',
    accentText: 'text-amber-400',
    text: 'text-white',
    muted: 'text-amber-100/75',
    subtitle: 'Global Retail · Prime · Books',
    stageBg: 'bg-gradient-to-br from-amber-50/70 via-stone-100 to-slate-200/60',
  },
  'google-play': {
    surface: 'from-white via-slate-50 to-emerald-50 border-slate-300/80',
    bgGradient: 'from-emerald-950 via-slate-900 to-teal-950',
    accentBar: 'from-emerald-400 via-sky-400 to-amber-400',
    accentText: 'text-emerald-700',
    text: 'text-slate-900',
    muted: 'text-slate-500',
    subtitle: 'Apps · Games · Movies · Books',
    stageBg: 'bg-gradient-to-br from-emerald-50/70 via-white to-sky-50/80',
  },
  'razer-gold': {
    surface: 'from-neutral-950 via-[#0d1c12] to-black border-amber-500/50',
    bgGradient: 'from-neutral-950 via-[#0a1d11] to-black',
    accentBar: 'from-emerald-400 via-amber-400 to-emerald-500',
    accentText: 'text-amber-400',
    text: 'text-white',
    muted: 'text-emerald-200/75',
    subtitle: 'Digital Gaming Credit & PINs',
    stageBg: 'bg-gradient-to-br from-emerald-50/70 via-neutral-100 to-amber-50/70',
  },
  xbox: {
    surface: 'from-[#107C10] via-[#0b5a0b] to-[#052905] border-emerald-400/40',
    bgGradient: 'from-[#107C10] via-[#0c5d0c] to-[#062b06]',
    accentBar: 'from-lime-300 via-green-400 to-emerald-500',
    accentText: 'text-lime-300',
    text: 'text-white',
    muted: 'text-green-100/80',
    subtitle: 'Game Pass · Console & PC Store',
    stageBg: 'bg-gradient-to-br from-green-50/80 via-slate-100 to-emerald-100/60',
  },
};

export function getBrandCardTheme(slug: string): CardTheme {
  return (
    BRAND_CARD_THEMES[slug] || {
      surface: 'from-slate-900 via-slate-800 to-slate-950 border-slate-700',
      bgGradient: 'from-slate-900 via-slate-800 to-slate-950',
      accentBar: 'from-amber-300 via-amber-500 to-amber-300',
      accentText: 'text-amber-300',
      text: 'text-white',
      muted: 'text-slate-300',
      subtitle: 'Digital Gift Card',
      stageBg: 'bg-slate-100',
    }
  );
}

/**
 * Storefront-only ISO-ratio gift card preview artwork.
 * Never used to overlay or watermark delivered customer gift-card files.
 */
export function StoreVisualFrame({
  store,
  denominationLabel,
  aspectClass = 'aspect-[16/10]',
  compact = false,
}: {
  store: Pick<StorePublic, 'slug' | 'name' | 'imageUrl' | 'logoUrl' | 'accentHex' | 'category'>;
  denominationLabel?: string;
  aspectClass?: string;
  compact?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const theme = getBrandCardTheme(store.slug);

  if (store.imageUrl && !imgError) {
    const isPortraitUploaded = store.imageUrl.startsWith('/assets/aistudio/');
    return (
      <div className={`relative w-full ${aspectClass} overflow-hidden ${theme.stageBg} flex items-center justify-center ${isPortraitUploaded ? 'p-3' : 'p-4 sm:p-5'}`}>
        <div
          className={`relative w-full h-full rounded-xl overflow-hidden shadow-[0_14px_30px_-10px_rgba(11,18,32,0.28)] ring-1 ring-black/10 transition-transform duration-500 ease-out group-hover:scale-[1.03] group-hover:-translate-y-0.5 bg-white ${
            isPortraitUploaded ? 'flex items-center justify-center p-2' : ''
          }`}
        >
          <img
            src={store.imageUrl}
            alt={`${store.name} digital gift card`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`h-full w-full ${isPortraitUploaded ? 'object-contain' : 'object-cover'}`}
          />
          {denominationLabel && !isPortraitUploaded && (
            <div className="absolute bottom-2.5 right-2.5 bg-[#0B1220]/90 text-white px-2.5 py-1 rounded-md font-mono text-xs font-semibold tabular-nums backdrop-blur-xs">
              {denominationLabel}
            </div>
          )}
        </div>
        {store.logoUrl && !compact && (
          <div className="absolute left-5 top-5 h-8 w-8 rounded-md bg-white/95 p-1 shadow-sm ring-1 ring-slate-200 flex items-center justify-center">
            <img
              src={store.logoUrl}
              alt={`${store.name} logo`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
        )}
      </div>
    );
  }

  // Authentic bespoke ISO-ratio gift card visual for stores without studio photo (Razer Gold, Xbox)
  return (
    <div className={`relative w-full ${aspectClass} overflow-hidden ${theme.stageBg} flex items-center justify-center p-4 sm:p-5`}>
      <div
        className={`relative w-full max-w-[340px] aspect-[1.586/1] rounded-xl border bg-gradient-to-br ${theme.surface} shadow-[0_16px_34px_-12px_rgba(11,18,32,0.45)] overflow-hidden p-4 sm:p-5 flex flex-col justify-between transition-transform duration-500 ease-out group-hover:scale-[1.03] group-hover:-translate-y-0.5 ${theme.text}`}
      >
        {/* Top metallic sheen ribbon */}
        <div className={`absolute top-0 inset-x-0 h-1 bg-gradient-to-r ${theme.accentBar}`} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-8 -bottom-10 h-28 w-28 rounded-full bg-white/5 blur-xl"
        />

        {/* Card Top Row */}
        <div className="relative flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            {store.logoUrl ? (
              <img
                src={store.logoUrl}
                alt={`${store.name} logo`}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded bg-white p-0.5 object-contain"
              />
            ) : (
              <span className={theme.accentText}>
                <StoreBrandGlyph slug={store.slug} className={compact ? 'w-6 h-6' : 'w-8 h-8'} />
              </span>
            )}
            <div className="leading-none">
              <div className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${theme.muted}`}>
                e-Gift Card
              </div>
            </div>
          </div>
          {denominationLabel ? (
            <span className="font-mono text-base sm:text-lg font-bold tabular-nums tracking-tight">
              {denominationLabel}
            </span>
          ) : (
            <span className={`text-[10px] font-medium uppercase tracking-[0.14em] ${theme.muted}`}>
              {store.category}
            </span>
          )}
        </div>

        {/* Card Bottom Row */}
        <div className="relative flex items-end justify-between gap-2">
          <div>
            <div className={`font-display font-semibold tracking-tight leading-none ${compact ? 'text-base' : 'text-xl sm:text-2xl'}`}>
              {store.name}
            </div>
            {!compact && (
              <div className={`mt-1.5 text-[11px] ${theme.muted}`}>
                {theme.subtitle}
              </div>
            )}
          </div>
          <div
            aria-hidden="true"
            className="h-5 w-7 rounded-[4px] border border-current/25 bg-white/10 shrink-0"
          />
        </div>
      </div>
    </div>
  );
}
