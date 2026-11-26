import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, Copy, LocateFixed, Minus, Plus } from 'lucide-react';
import type { LyricLine } from '../../types';
import { useT } from '../../i18n';
import { usePlayer } from '../../store/player';
import { copyToClipboard, cx } from '../../utils/format';

const lyricsOffsetByTrack = new Map<string, number>();

function setTrackOffsetCache(trackId: string, sec: number) {
  if (lyricsOffsetByTrack.has(trackId)) lyricsOffsetByTrack.delete(trackId);
  if (lyricsOffsetByTrack.size >= 50) {
    const first = lyricsOffsetByTrack.keys().next().value;
    if (first) lyricsOffsetByTrack.delete(first);
  }
  lyricsOffsetByTrack.set(trackId, sec);
}

/**
 * Synced lyrics: active line is bright and large while neighboring lines fade
 * and blur by distance. Tap any line to seek to it.
 */
export function Lyrics({ lines, compact, trackId }: { lines?: LyricLine[]; compact?: boolean; trackId?: string }) {
  const t = useT();
  const position = usePlayer((s) => s.position);
  const seek = usePlayer((s) => s.seek);
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const userScrolling = useRef(0);
  const scrollTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [manualScroll, setManualScroll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [offsetSec, setOffsetSec] = useState(() => (trackId ? lyricsOffsetByTrack.get(trackId) ?? 0 : 0));

  const updateOffset = (nextOffset: number) => {
    try {
      window.getSelection()?.removeAllRanges();
    } catch (_) {}
    const clamped = Math.max(-5, Math.min(5, Math.round(nextOffset * 10) / 10));
    setOffsetSec(clamped);
    if (trackId) setTrackOffsetCache(trackId, clamped);
  };

  const active = useMemo(() => {
    if (!lines?.length) return -1;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time + offsetSec <= position + 0.15) idx = i;
      else break;
    }
    return idx;
  }, [lines, position, offsetSec]);

  const scrollToActive = (behavior: ScrollBehavior = 'smooth') => {
    const el = lineRefs.current[Math.max(active, 0)];
    const box = containerRef.current;
    if (!el || !box) return;
    const target = el.offsetTop - box.clientHeight * (compact ? 0.3 : 0.35);
    box.scrollTo({ top: target, behavior });
  };

  // Reset scroll position and line refs when track or lyrics change
  useEffect(() => {
    lineRefs.current = [];
    userScrolling.current = 0;
    setManualScroll(false);
    setCopied(false);
    setOffsetSec(trackId ? lyricsOffsetByTrack.get(trackId) ?? 0 : 0);
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
    return () => {
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, [lines, trackId]);

  // Center the active line (unless the user is scrolling manually).
  useEffect(() => {
    const el = lineRefs.current[Math.max(active, 0)];
    const box = containerRef.current;
    if (!el || !box || Date.now() - userScrolling.current < 2500) return;
    const target = el.offsetTop - box.clientHeight * (compact ? 0.3 : 0.35);
    box.scrollTo({ top: target, behavior: 'smooth' });
  }, [active, compact]);

  const markManualScroll = () => {
    userScrolling.current = Date.now();
    setManualScroll(true);
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      setManualScroll(false);
    }, 2600);
  };

  const handleCopyLyrics = async () => {
    if (!lines?.length) return;
    const text = lines.map((l) => l.text.trim()).filter(Boolean).join('\n');
    if (await copyToClipboard(text)) {
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    }
  };

  if (!lines?.length) {
    return <div className="lyrics lyrics--empty">{t.noLyrics}</div>;
  }

  return (
    <div className="lyrics-wrap">
      <div
        ref={containerRef}
        className={cx('lyrics', compact && 'lyrics--compact')}
        onWheel={markManualScroll}
        onTouchMove={markManualScroll}
      >
        <div className="lyrics__pad-top" />
        {lines.map((line, i) => {
          const dist = active < 0 ? i + 1 : Math.abs(i - active);
          const isBreak = !line.text.trim();
          return (
            <button
              key={i}
              ref={(el) => {
                lineRefs.current[i] = el;
              }}
              className={cx('lyrics__line', i === active && 'is-active', i < active && 'is-past', isBreak && 'is-break')}
              style={{ '--dist': Math.min(dist, 4) } as CSSProperties}
              onClick={() => {
                userScrolling.current = 0;
                setManualScroll(false);
                seek(Math.max(0, line.time + offsetSec));
              }}
            >
              {isBreak ? <span className="lyrics__dots">• • •</span> : line.text}
            </button>
          );
        })}
        <div className="lyrics__pad-bottom" />
      </div>

      <div className="lyrics-tools">
        {manualScroll && (
          <button
            type="button"
            className="lyrics-tools__btn"
            onClick={() => {
              userScrolling.current = 0;
              setManualScroll(false);
              scrollToActive('smooth');
            }}
            aria-label={t.resyncLyrics}
            title={t.resyncLyrics}
          >
            <LocateFixed size={14} />
            <span>{t.resyncLyrics}</span>
          </button>
        )}
        <div className="lyrics-tools__sync" role="group" aria-label={t.lyricsOffset}>
          <button
            type="button"
            className="lyrics-tools__step"
            onClick={() => updateOffset(offsetSec - 0.5)}
            aria-label={`${t.lyricsOffset} -0.5s`}
          >
            <Minus size={12} />
          </button>
          <button
            type="button"
            className="lyrics-tools__offset"
            onClick={() => updateOffset(0)}
            title={t.reset}
          >
            <span key={offsetSec === 0 ? 'default' : 'custom'}>
              {offsetSec === 0 ? t.lyricsOffset : `${offsetSec > 0 ? '+' : ''}${offsetSec.toFixed(1)}s`}
            </span>
          </button>
          <button
            type="button"
            className="lyrics-tools__step"
            onClick={() => updateOffset(offsetSec + 0.5)}
            aria-label={`${t.lyricsOffset} +0.5s`}
          >
            <Plus size={12} />
          </button>
        </div>
        <button
          type="button"
          className="lyrics-tools__btn"
          onClick={handleCopyLyrics}
          aria-label={copied ? t.lyricsCopied : t.copyLyrics}
          title={copied ? t.lyricsCopied : t.copyLyrics}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? t.lyricsCopied : t.copyLyrics}</span>
        </button>
      </div>
    </div>
  );
}
