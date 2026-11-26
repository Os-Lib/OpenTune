import { useRef, useState, useEffect, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { Ellipsis, ListOrdered, MicVocal, Moon, Repeat, Star, X } from 'lucide-react';
import { useT } from '../../i18n';
import { useCurrentTrack, usePlayer } from '../../store/player';
import { useIsFavorite, useSettings } from '../../store/settings';
import { useAudioSettings } from '../../store/audioSettings';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { cx, formatTime } from '../../utils/format';
import type { Track } from '../../types';
import { registerTrack } from '../../data/catalog';
import { Artwork } from '../Artwork';
import { getAudioAnalyser } from '../AudioEngine';
import { AudioSettingsModal } from '../AudioSettingsModal';
import { LyricsIcon } from '../Icons';
import { Slider } from '../Slider';
import { TransportControls, VolumeControl } from '../TopBar';
import { Lyrics } from './Lyrics';
import { QueueList } from '../QueuePanel';
import { TrackMenu } from '../TrackMenu';
import { DevicePicker } from '../DevicePicker';
import './FullPlayer.css';

function AudioVisualizer({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const barCount = 24;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 360;
    const h = 26;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawBars = (vals: number[]) => {
      ctx.clearRect(0, 0, w, h);
      const gap = 4;
      const barW = (w - gap * (barCount - 1)) / barCount;
      for (let i = 0; i < barCount; i++) {
        const amp = Math.max(0.08, Math.min(1, vals[i] ?? 0.08));
        const bh = Math.max(3, amp * (h - 2));
        const x = i * (barW + gap);
        const y = h - bh;
        ctx.fillStyle = `rgba(255, 255, 255, ${0.28 + amp * 0.58})`;
        if (typeof ctx.roundRect === 'function') {
          ctx.beginPath();
          ctx.roundRect(x, y, barW, bh, 2);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, barW, bh);
        }
      }
    };

    if (!active) {
      drawBars(new Array(barCount).fill(0.08));
      return;
    }

    let raf = 0;
    let bins: Uint8Array<ArrayBuffer> | null = null;
    const render = () => {
      const analyser = getAudioAnalyser();
      const vals = new Array<number>(barCount);
      if (analyser) {
        if (!bins || bins.length !== analyser.frequencyBinCount) {
          bins = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(bins);
        for (let i = 0; i < barCount; i++) {
          const idx = Math.min(bins.length - 1, Math.floor((i / barCount) * (bins.length * 0.85)));
          vals[i] = bins[idx] / 255;
        }
      } else {
        vals.fill(0.1);
      }
      drawBars(vals);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  return <canvas ref={canvasRef} className="fp__visualizer" aria-hidden="true" />;
}

/** Animated background: blurred cover artwork blobs drifting slowly. */
function AmbientBackground({ track }: { track?: Track }) {
  const colors = track?.artwork?.colors;
  const c1 = colors?.[0] || '#333';
  const c2 = colors?.[1] || colors?.[0] || '#555';
  const c3 = colors?.[2] || colors?.[1] || colors?.[0] || '#222';
  return (
    <div className="fp__bg" aria-hidden>
      <div className="fp__blob fp__blob--1" style={{ background: c1 }} />
      <div className="fp__blob fp__blob--2" style={{ background: c2 }} />
      <div className="fp__blob fp__blob--3" style={{ background: c3 }} />
      <div className="fp__blob fp__blob--4" style={{ background: c2 }} />
      <div className="fp__shade" />
    </div>
  );
}

function Progress({ track }: { track: Track }) {
  const position = usePlayer((s) => s.position);
  const seek = usePlayer((s) => s.seek);
  const [scrubPos, setScrubPos] = useState<number | null>(null);

  const duration = track.duration || 1;
  const displayPos = scrubPos ?? position;

  return (
    <div className="fp__progress">
      <Slider
        variant="glass"
        showThumb={false}
        value={Math.max(0, Math.min(1, displayPos / duration))}
        onChange={(v) => setScrubPos(v * duration)}
        onCommit={(v) => {
          setScrubPos(null);
          seek(v * duration);
        }}
        label={track.title}
      />
      <div className="fp__times">
        <span>{formatTime(displayPos)}</span>
        <span>-{formatTime(Math.max(0, duration - displayPos))}</span>
      </div>
    </div>
  );
}

function Meta({ track, onNavigate }: { track: Track; onNavigate: () => void }) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const fav = useIsFavorite(track.id);
  const toggleFav = useSettings((s) => s.toggleFavorite);
  return (
    <div className="fp__meta">
      <div className="fp__meta-text">
        <div className="fp__title ellipsis">
          {track.title}
          {track.explicit && <span className="explicit">E</span>}
        </div>
        <div className="fp__artist ellipsis">
          <Link to={`/artist/${track.artistId}`} onClick={onNavigate}>
            {track.artistName}
          </Link>
          <span className="fp__album-part">
            {' — '}
            <Link to={`/album/${track.albumId}`} onClick={onNavigate}>
              {track.albumTitle}
            </Link>
          </span>
        </div>
      </div>
      <button
        className={cx('fp__round-btn', fav && 'is-on')}
        onClick={() => {
          registerTrack(track);
          toggleFav(track.id);
        }}
        aria-label={t.love}
      >
        <Star size={15} fill={fav ? 'currentColor' : 'none'} strokeWidth={2.2} />
      </button>
      <button className="fp__round-btn" aria-label={t.more} onClick={() => setMenuOpen(true)}>
        <Ellipsis size={16} strokeWidth={2.4} />
      </button>
      <TrackMenu track={menuOpen ? track : null} onClose={() => setMenuOpen(false)} />
    </div>
  );
}

type MobileView = 'art' | 'lyrics' | 'queue';

export function FullPlayer() {
  const t = useT();
  const open = usePlayer((s) => s.fullPlayerOpen);
  const lyricsOpen = usePlayer((s) => s.lyricsOpen);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const sleepEndAt = usePlayer((s) => s.sleepEndAt);
  const sleepEndOfTrack = usePlayer((s) => s.sleepEndOfTrack);
  const abLoopStart = usePlayer((s) => s.abLoopStart);
  const abLoopEnd = usePlayer((s) => s.abLoopEnd);
  const clearAbLoop = usePlayer((s) => s.clearAbLoop);
  const remoteControlling = usePlayer((s) => s.remoteControlling);
  const vocalRemover = useAudioSettings((s) => s.vocalRemover);
  const playbackRate = useAudioSettings((s) => s.playbackRate);
  const visualizer = useAudioSettings((s) => s.visualizer);
  const toggleVocalRemover = useAudioSettings((s) => s.toggleVocalRemover);
  const { setFullPlayer, setLyrics } = usePlayer.getState();
  const track = useCurrentTrack();
  const isMobile = useIsMobile();
  const [mobileView, setMobileView] = useState<MobileView>('art');
  const [now, setNow] = useState(() => Date.now());
  const close = () => setFullPlayer(false);

  useEffect(() => {
    if (open && !track) {
      setFullPlayer(false);
    }
  }, [open, track, setFullPlayer]);

  useEffect(() => {
    if (!open || !sleepEndAt) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open, sleepEndAt]);

  const sleepRemainSec = sleepEndAt ? Math.max(0, Math.ceil((sleepEndAt - now) / 1000)) : 0;
  const sleepBadgeText = sleepEndOfTrack
    ? t.sleepTimerEndOfTrack
    : sleepEndAt && sleepRemainSec > 0
      ? `${Math.floor(sleepRemainSec / 60)}:${(sleepRemainSec % 60).toString().padStart(2, '0')}`
      : null;

  // Swipe down to dismiss (mobile)
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  const dragYRef = useRef(0);
  const capturedRef = useRef(false);
  const onDragStart = (e: PointerEvent) => {
    if (!isMobile) return;
    dragStart.current = e.clientY;
    dragYRef.current = 0;
    capturedRef.current = false;
  };
  const onDragMove = (e: PointerEvent) => {
    if (dragStart.current === null) return;
    const dy = Math.max(0, e.clientY - dragStart.current);
    if (dy > 5 && !capturedRef.current) {
      capturedRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch (_) {}
    }
    dragYRef.current = dy;
    setDragY(dy);
  };
  const onDragEnd = (e: PointerEvent) => {
    if (dragStart.current === null) return;
    if (capturedRef.current) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
    }
    const shouldClose = dragYRef.current > 120;
    dragStart.current = null;
    dragYRef.current = 0;
    capturedRef.current = false;
    setDragY(0);
    if (shouldClose) close();
  };

  const toggleMobileView = (v: MobileView) => setMobileView((cur) => (cur === v ? 'art' : v));

  return (
    <div
      className={cx('fp', open && Boolean(track) && 'is-open', isMobile ? 'fp--mobile' : 'fp--desktop', dragY > 0 && 'is-dragging')}
      style={dragY ? { transform: `translateY(${dragY}px)` } : undefined}
      aria-hidden={!open || !track}
      role="dialog"
      aria-label={track ? track.title : t.notPlaying}
    >
      <AmbientBackground track={track} />

      {(sleepBadgeText || playbackRate !== 1 || abLoopStart !== null) && track && (
        <div className="fp__badges">
          {playbackRate !== 1 && <span className="fp__badge">{playbackRate}x</span>}
          {abLoopStart !== null && (
            <button type="button" className="fp__badge fp__badge--btn" onClick={clearAbLoop} title={t.abLoopClear}>
              <Repeat size={12} />
              <span>
                {formatTime(abLoopStart)}
                {abLoopEnd !== null ? `–${formatTime(abLoopEnd)}` : '…'}
              </span>
            </button>
          )}
          {sleepBadgeText && (
            <span className="fp__badge">
              <Moon size={12} /> {sleepBadgeText}
            </span>
          )}
        </div>
      )}

      {track && !isMobile && (
        <>
          <button className="fp__close" onClick={close} aria-label={t.close}>
            <X size={22} strokeWidth={1.8} />
          </button>
          <div className={cx('fp__layout', lyricsOpen && 'has-lyrics')}>
            <section className="fp__player">
              <Artwork art={track.artwork} className="fp__art" />
              <Meta track={track} onNavigate={close} />
              {visualizer && <AudioVisualizer active={open && isPlaying && !remoteControlling} />}
              <Progress track={track} />
              <TransportControls size="lg" />
              <VolumeControl variant="glass" />
            </section>
            {lyricsOpen && (
              <section className="fp__lyrics">
                <Lyrics key={track.id} lines={track.lyrics} trackId={track.id} />
              </section>
            )}
          </div>
          <button
            className={cx('fp__lyrics-toggle', lyricsOpen && 'is-on')}
            onClick={() => setLyrics(!lyricsOpen)}
            aria-label={t.lyrics}
          >
            <LyricsIcon size={20} />
          </button>
          <button
            className={cx('fp__lyrics-toggle', vocalRemover && 'is-on')}
            style={{ right: 70, ...(vocalRemover ? { color: 'var(--accent, #fa2d48)' } : {}) }}
            onClick={toggleVocalRemover}
            aria-label={t.karaokeSection}
            title={t.karaokeMode}
          >
            <MicVocal size={20} />
          </button>
          <AudioSettingsModal variant="desktop-fp" />
        </>
      )}

      {track && isMobile && (
        <div className={cx('fpm', `fpm--${mobileView}`, !isPlaying && 'is-paused')}>
          <div
            className="fpm__handle-area"
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
          >
            <button className="fpm__grabber" onClick={close} aria-label={t.close} />
          </div>

          {mobileView === 'art' ? (
            <div className="fpm__art-wrap">
              <Artwork art={track.artwork} className="fpm__art" />
            </div>
          ) : (
            <>
              <div className="fpm__mini-head">
                <Artwork art={track.artwork} className="fpm__mini-art" showText={false} />
                <div className="fpm__mini-text">
                  <div className="fp__title ellipsis">{track.title}</div>
                  <div className="fp__artist ellipsis">{track.artistName}</div>
                </div>
              </div>
              <div className="fpm__panel">
                {mobileView === 'lyrics' ? (
                  <Lyrics key={track.id} lines={track.lyrics} compact trackId={track.id} />
                ) : (
                  <QueueList dark />
                )}
              </div>
            </>
          )}

          <div className="fpm__controls">
            {mobileView === 'art' && <Meta track={track} onNavigate={close} />}
            <Progress track={track} />
            <TransportControls size="lg" />
            <VolumeControl variant="glass" />
            <div className="fpm__bottom">
              <button
                className={cx('fpm__icon', mobileView === 'lyrics' && 'is-on')}
                onClick={() => toggleMobileView('lyrics')}
                aria-label={t.lyrics}
              >
                <LyricsIcon size={22} />
              </button>
              <button
                className={cx('fpm__icon', vocalRemover && 'is-on')}
                onClick={toggleVocalRemover}
                aria-label={t.karaokeSection}
                title={t.karaokeMode}
                style={vocalRemover ? { color: 'var(--accent, #fa2d48)' } : undefined}
              >
                <MicVocal size={22} />
              </button>
              <AudioSettingsModal variant="mobile-fp" />
              <DevicePicker variant="fullplayer" />
              <button
                className={cx('fpm__icon', mobileView === 'queue' && 'is-on')}
                onClick={() => toggleMobileView('queue')}
                aria-label={t.queue}
              >
                <ListOrdered size={22} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
