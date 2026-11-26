/**
 * Solid SF-Symbols-style transport icons (play, pause, next, previous).
 * Remaining icons are imported from lucide-react.
 */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = (size = 24, props: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'currentColor',
  'aria-hidden': true,
  ...props,
});

export const PlayIcon = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <path d="M7 4.6v14.8c0 1 1.1 1.6 1.9 1.1l11.6-7.4c.8-.5.8-1.7 0-2.2L8.9 3.5C8.1 3 7 3.6 7 4.6z" />
  </svg>
);

export const PauseIcon = ({ size, ...p }: P) => (
  <svg {...base(size, p)}>
    <rect x="5.5" y="3.5" width="4.6" height="17" rx="1.3" />
    <rect x="13.9" y="3.5" width="4.6" height="17" rx="1.3" />
  </svg>
);

export const ForwardIcon = ({ size, ...p }: P) => (
  <svg {...base(size, p)} viewBox="0 0 28 24">
    <path d="M2 6.2v11.6c0 .9 1 1.4 1.7.9l8.6-5.8c.6-.4.6-1.4 0-1.8L3.7 5.3C3 4.8 2 5.3 2 6.2z" />
    <path d="M14 6.2v11.6c0 .9 1 1.4 1.7.9l8.6-5.8c.6-.4.6-1.4 0-1.8l-8.6-5.8c-.7-.5-1.7 0-1.7.9z" />
  </svg>
);

export const BackwardIcon = ({ size, ...p }: P) => (
  <svg {...base(size, p)} viewBox="0 0 28 24" style={{ transform: 'scaleX(-1)', ...p.style }}>
    <path d="M2 6.2v11.6c0 .9 1 1.4 1.7.9l8.6-5.8c.6-.4.6-1.4 0-1.8L3.7 5.3C3 4.8 2 5.3 2 6.2z" />
    <path d="M14 6.2v11.6c0 .9 1 1.4 1.7.9l8.6-5.8c.6-.4.6-1.4 0-1.8l-8.6-5.8c-.7-.5-1.7 0-1.7.9z" />
  </svg>
);

/** Lyrics icon (quote speech bubble). */
export const LyricsIcon = ({ size, ...p }: P) => (
  <svg {...base(size, p)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
    <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6l-4.5 3.2c-.4.3-.9 0-.9-.4V18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
    <path d="M8.6 9.2h2.2v2.2c0 1.1-.6 1.8-1.6 2.1M13.2 9.2h2.2v2.2c0 1.1-.6 1.8-1.6 2.1" strokeLinecap="round" />
  </svg>
);

/** App brand mark (music note inside a rounded square). */
export const LogoMark = ({ size = 22, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden {...p}>
    <defs>
      <linearGradient id="otg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fb5c74" />
        <stop offset="1" stopColor="#fa233b" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="14" fill="url(#otg)" />
    <path d="M42 14v24.5a6.5 6.5 0 1 1-4-6V22l-14 3.2V44a6.5 6.5 0 1 1-4-6V19.6z" fill="#fff" />
  </svg>
);
