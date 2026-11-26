import { useMemo, useState, type CSSProperties } from 'react';
import { Music } from 'lucide-react';
import type { Artwork as Art } from '../types';
import { cx } from '../utils/format';
import { LogoMark } from './Icons';
import './Artwork.css';

const GOOGLE_THUMB_HOST_RE = /^https:\/\/(?:[a-z0-9-]+\.)?(?:googleusercontent|ggpht)\.com\//i;

function buildCandidateList(art?: Art): string[] {
  const out: string[] = [];
  const pushUnique = (u?: string) => {
    if (!u || typeof u !== 'string') return;
    const trimmed = u.trim();
    if (!trimmed || out.includes(trimmed)) return;
    out.push(trimmed);
  };

  if (art?.image) {
    if (GOOGLE_THUMB_HOST_RE.test(art.image)) {
      pushUnique(`/api/thumb?u=${encodeURIComponent(art.image)}`);
    }
    pushUnique(art.image);
  }
  if (Array.isArray(art?.fallbackImages)) {
    for (const fb of art.fallbackImages) {
      if (fb && GOOGLE_THUMB_HOST_RE.test(fb)) {
        pushUnique(`/api/thumb?u=${encodeURIComponent(fb)}`);
      }
      pushUnique(fb);
    }
  }
  return out;
}

/** CSS gradient background for generated artwork covers. */
export function artBackground(a?: Art): string {
  const colors = a?.colors && a.colors.length >= 3 ? a.colors : ['#fa2d48', '#8a2be2', '#1a1a24'];
  const [c1, c2, c3] = colors;
  const pattern = a?.pattern || 'mesh';
  switch (pattern) {
    case 'mesh':
      return `radial-gradient(at 18% 22%, ${c2} 0, transparent 55%),
        radial-gradient(at 85% 18%, ${c3} 0, transparent 50%),
        radial-gradient(at 70% 85%, ${c1} 0, transparent 60%),
        radial-gradient(at 15% 90%, ${c3} 0, transparent 45%),
        linear-gradient(160deg, ${c1}, ${c2})`;
    case 'sunburst':
      return `conic-gradient(from 210deg at 35% 50%, ${c1}, ${c2} 25%, ${c3} 50%, ${c2} 75%, ${c1})`;
    case 'circle':
      return `radial-gradient(circle at 50% 46%, ${c3} 0 22%, transparent 22.5%),
        radial-gradient(circle at 50% 46%, ${c2} 0 36%, transparent 36.5%),
        linear-gradient(180deg, ${c1}, color-mix(in srgb, ${c1} 60%, #000))`;
    case 'stripes':
      return `repeating-linear-gradient(115deg, ${c1} 0 18px, ${c2} 18px 36px, ${c3} 36px 54px)`;
    case 'diagonal':
      return `linear-gradient(135deg, ${c1} 0%, ${c2} 55%, ${c3} 100%)`;
    case 'waves':
      return `repeating-radial-gradient(circle at 0% 100%, ${c1} 0 14px, ${c2} 14px 28px),
        linear-gradient(${c1}, ${c3})`;
    case 'split':
      return `linear-gradient(180deg, ${c1} 0 58%, ${c3} 58% 100%),
        radial-gradient(circle at 70% 40%, ${c2}, transparent 60%)`;
    case 'rings':
      return `repeating-radial-gradient(circle at 50% 55%, ${c1} 0 10px, ${c3} 10px 12px, ${c1} 12px 20px),
        ${c2}`;
    default:
      return `linear-gradient(135deg, ${c1}, ${c2})`;
  }
}

interface Props {
  art: Art;
  className?: string;
  style?: CSSProperties;
  round?: boolean;
  /** Show oversized label text and corner badge (medium/large sizes only). */
  showText?: boolean;
  alt?: string;
}

export function Artwork({ art, className, style, round, showText = true, alt = '' }: Props) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  const candidates = useMemo(
    () => buildCandidateList(art),
    [art?.image, art?.fallbackImages?.join('|')],
  );

  const activeUrl = candidates.find((u) => !failedUrls.includes(u)) ?? null;
  const isLoaded = activeUrl !== null && loadedUrl === activeUrl;
  const hasImage = activeUrl !== null;
  const bg = artBackground(art);

  return (
    <div
      className={cx('artwork', round && 'artwork--round', className)}
      style={{ background: bg, ...style }}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
    >
      {hasImage && (
        <img
          key={activeUrl}
          ref={(el) => {
            if (el && el.complete && el.naturalWidth > 0 && loadedUrl !== activeUrl) {
              setLoadedUrl(activeUrl);
            }
          }}
          src={activeUrl}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => setLoadedUrl(activeUrl)}
          onError={() => {
            setFailedUrls((prev) => (prev.includes(activeUrl) ? prev : [...prev, activeUrl]));
          }}
          style={{
            opacity: isLoaded ? 1 : 0,
            transition: 'opacity 0.2s ease',
          }}
        />
      )}
      {!hasImage && art?.pattern === 'split' && (
        <div className="artwork__sun" style={{ background: art.colors?.[1] || 'rgba(255,255,255,0.2)' }} />
      )}
      {!hasImage && !art?.text && (
        <div className="artwork__fallback-icon">
          <Music size={22} style={{ opacity: 0.35, color: '#fff' }} />
        </div>
      )}
      {showText && art?.badge && (
        <span className="artwork__badge">
          <LogoMark size={11} /> OpenTune
        </span>
      )}
      {showText && art?.text && !hasImage && (
        <span className="artwork__text" style={{ color: art?.textColor || '#fff' }}>
          {art.text}
        </span>
      )}
    </div>
  );
}
