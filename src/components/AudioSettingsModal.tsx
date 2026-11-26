import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Moon, Repeat, RotateCcw, Sliders, X } from 'lucide-react';
import { useAudioSettings, EQ_BANDS, EQ_PRESETS } from '../store/audioSettings';
import { usePlayer } from '../store/player';
import { useT } from '../i18n';
import { formatTime } from '../utils/format';
import './AudioSettingsModal.css';

function formatFreq(f: number): string {
  if (f >= 1000) return `${f / 1000}k`;
  return `${f}`;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SLEEP_MINUTES = [15, 30, 45, 60];

export function AudioSettingsModal({ variant = 'topbar' }: { variant?: 'topbar' | 'desktop-fp' | 'mobile-fp' }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const t = useT();

  const hasTrack = usePlayer((s) => s.queue.length > 0);
  const sleepEndAt = usePlayer((s) => s.sleepEndAt);
  const sleepEndOfTrack = usePlayer((s) => s.sleepEndOfTrack);
  const setSleepTimer = usePlayer((s) => s.setSleepTimer);
  const abLoopStart = usePlayer((s) => s.abLoopStart);
  const abLoopEnd = usePlayer((s) => s.abLoopEnd);
  const setAbPointA = usePlayer((s) => s.setAbPointA);
  const setAbPointB = usePlayer((s) => s.setAbPointB);
  const clearAbLoop = usePlayer((s) => s.clearAbLoop);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  useEffect(() => {
    if (!open || !sleepEndAt) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open, sleepEndAt]);

  const {
    eqEnabled,
    eqPreset,
    eqGains,
    crossfade,
    gapless,
    normalize,
    vocalRemover,
    vocalAmount,
    autoplay,
    playbackRate,
    visualizer,
    setEqEnabled,
    setPreset,
    setBand,
    setCrossfade,
    setGapless,
    setNormalize,
    setVocalRemover,
    setVocalAmount,
    setAutoplay,
    setPlaybackRate,
    setVisualizer,
    reset,
  } = useAudioSettings();

  const sleepBadge = sleepEndOfTrack
    ? t.sleepTimerEndOfTrack
    : sleepEndAt && sleepEndAt > now
      ? t.sleepTimerRemaining(formatCountdown(sleepEndAt - now))
      : null;

  const hasActiveFeature = Boolean(sleepEndAt) || sleepEndOfTrack || playbackRate !== 1 || eqEnabled || abLoopEnd !== null;
  const triggerClass =
    variant === 'desktop-fp'
      ? 'fp__lyrics-toggle am-trigger-btn'
      : variant === 'mobile-fp'
        ? 'fpm__icon am-trigger-btn'
        : 'icon-btn am-trigger-btn';

  const modalContent = open ? (
    <div className="audio-modal-backdrop" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={t.audioSettings}>
      <div className="audio-modal" onClick={(e) => e.stopPropagation()}>
        <div className="am-header">
          <span className="am-header__title">{t.audioSettings}</span>
          <div className="am-header__actions">
            <button type="button" className="am-reset-btn" onClick={reset} title={t.eqReset}>
              <RotateCcw size={14} />
              <span>{t.reset}</span>
            </button>
            <button type="button" className="am-header__close" onClick={() => setOpen(false)} aria-label={t.close}>
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="am-content">
              {/* SEZIONE 1: EQUALIZZATORE */}
              <div className="am-section">
                <div className="am-section-title">
                  <span>{t.eqTitle}</span>
                  <label className="am-switch">
                    <input
                      type="checkbox"
                      checked={eqEnabled}
                      onChange={(e) => setEqEnabled(e.target.checked)}
                    />
                    <span className="am-slider-round" />
                  </label>
                </div>

                {/* Preset pillole */}
                <div className="am-eq-presets">
                  {Object.entries(EQ_PRESETS).map(([key, val]) => (
                    <button
                      key={key}
                      className={`am-preset-pill ${eqPreset === key ? 'is-selected' : ''}`}
                      onClick={() => setPreset(key)}
                    >
                      {(t.eqPresets as Record<string, string>)[key] || val.label}
                    </button>
                  ))}
                </div>

                {/* Sliders verticali */}
                <div className="am-eq-sliders" style={{ opacity: eqEnabled ? 1 : 0.4 }}>
                  {EQ_BANDS.map((freq, i) => (
                    <div key={freq} className="am-eq-col">
                      <span className="am-eq-val">{eqGains[i] > 0 ? `+${eqGains[i]}` : eqGains[i]}</span>
                      <input
                        type="range"
                        className="am-eq-slider-vertical"
                        min="-12"
                        max="12"
                        step="0.5"
                        value={eqGains[i]}
                        disabled={!eqEnabled}
                        onChange={(e) => setBand(i, parseFloat(e.target.value))}
                      />
                      <span className="am-eq-freq">{formatFreq(freq)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* SEZIONE 2: KARAOKE */}
              <div className="am-section">
                <div className="am-section-title">{t.karaokeSection}</div>
                <div className="am-row">
                  <div className="am-row__label">
                    <span className="am-row__name">{t.karaokeMode}</span>
                    <span className="am-row__desc">{t.karaokeDesc}</span>
                  </div>
                  <label className="am-switch">
                    <input
                      type="checkbox"
                      checked={vocalRemover}
                      onChange={(e) => setVocalRemover(e.target.checked)}
                    />
                    <span className="am-slider-round" />
                  </label>
                </div>
                {vocalRemover && (
                  <div className="am-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>{t.karaokeAmount}</span>
                      <strong style={{ color: 'var(--accent, #fa2d48)' }}>{Math.round(vocalAmount * 100)}%</strong>
                    </div>
                    <input
                      type="range"
                      className="am-range-slider"
                      min="0.2"
                      max="1"
                      step="0.05"
                      value={vocalAmount}
                      onChange={(e) => setVocalAmount(parseFloat(e.target.value))}
                    />
                  </div>
                )}
              </div>

              {/* SEZIONE 3: VELOCITA E SLEEP TIMER */}
              <div className="am-section">
                <div className="am-section-title">
                  <span>{t.playbackSpeed}</span>
                  <strong style={{ color: 'var(--accent, #fa2d48)', fontSize: 12 }}>
                    {playbackRate === 1 ? t.playbackSpeedNormal : `${playbackRate}x`}
                  </strong>
                </div>
                <div className="am-eq-presets">
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      className={`am-preset-pill ${playbackRate === rate ? 'is-selected' : ''}`}
                      onClick={() => setPlaybackRate(rate)}
                    >
                      {rate === 1 ? `1x (${t.playbackSpeedNormal})` : `${rate}x`}
                    </button>
                  ))}
                </div>

                <div className="am-section-title" style={{ marginTop: 4 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Moon size={13} /> {t.sleepTimer}
                  </span>
                  {sleepBadge && (
                    <strong style={{ color: 'var(--accent, #fa2d48)', fontSize: 12 }}>{sleepBadge}</strong>
                  )}
                </div>
                <div className="am-eq-presets">
                  <button
                    className={`am-preset-pill ${!sleepEndAt && !sleepEndOfTrack ? 'is-selected' : ''}`}
                    onClick={() => setSleepTimer(null)}
                  >
                    {t.sleepTimerOff}
                  </button>
                  {SLEEP_MINUTES.map((mins) => (
                    <button
                      key={mins}
                      className="am-preset-pill"
                      onClick={() => setSleepTimer(mins)}
                    >
                      {t.sleepTimerMinutes(mins)}
                    </button>
                  ))}
                  <button
                    className={`am-preset-pill ${sleepEndOfTrack ? 'is-selected' : ''}`}
                    onClick={() => setSleepTimer('track')}
                  >
                    {t.sleepTimerEndOfTrack}
                  </button>
                </div>

                <div className="am-section-title" style={{ marginTop: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Repeat size={13} /> {t.abLoop}
                  </span>
                  {abLoopStart !== null && (
                    <strong style={{ color: 'var(--accent, #fa2d48)', fontSize: 12 }}>
                      {formatTime(abLoopStart)}
                      {abLoopEnd !== null ? ` → ${formatTime(abLoopEnd)}` : ' → …'}
                    </strong>
                  )}
                </div>
                <div className="am-eq-presets">
                  <button
                    type="button"
                    disabled={!hasTrack}
                    className={`am-preset-pill ${abLoopStart !== null ? 'is-selected' : ''}`}
                    onClick={setAbPointA}
                  >
                    {t.abLoopSetA}
                  </button>
                  <button
                    type="button"
                    disabled={!hasTrack}
                    className={`am-preset-pill ${abLoopEnd !== null ? 'is-selected' : ''}`}
                    onClick={setAbPointB}
                  >
                    {t.abLoopSetB}
                  </button>
                  {(abLoopStart !== null || abLoopEnd !== null) && (
                    <button type="button" className="am-preset-pill" onClick={clearAbLoop}>
                      {t.abLoopClear}
                    </button>
                  )}
                </div>
              </div>

              {/* SEZIONE 4: RIPRODUZIONE & TRANSIZIONI */}
              <div className="am-section">
                <div className="am-section-title">{t.playbackSection}</div>

                {/* Crossfade */}
                <div className="am-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span className="am-row__name">{t.crossfade}</span>
                    <strong style={{ color: 'var(--accent, #fa2d48)' }}>
                      {crossfade > 0 ? t.crossfadeSeconds(crossfade) : t.crossfadeOff}
                    </strong>
                  </div>
                  <span className="am-row__desc" style={{ marginBottom: 4 }}>
                    {t.crossfadeDesc}
                  </span>
                  <input
                    type="range"
                    className="am-range-slider"
                    min="0"
                    max="12"
                    step="1"
                    value={crossfade}
                    onChange={(e) => setCrossfade(parseInt(e.target.value, 10))}
                  />
                </div>

                {/* Gapless Playback */}
                <div className="am-row">
                  <div className="am-row__label">
                    <span className="am-row__name">{t.gaplessPlayback}</span>
                    <span className="am-row__desc">{t.gaplessDesc}</span>
                  </div>
                  <label className="am-switch">
                    <input
                      type="checkbox"
                      checked={gapless}
                      onChange={(e) => setGapless(e.target.checked)}
                    />
                    <span className="am-slider-round" />
                  </label>
                </div>

                {/* Normalizzazione audio */}
                <div className="am-row">
                  <div className="am-row__label">
                    <span className="am-row__name">{t.normalizeVolume}</span>
                    <span className="am-row__desc">{t.normalizeDesc}</span>
                  </div>
                  <label className="am-switch">
                    <input
                      type="checkbox"
                      checked={normalize}
                      onChange={(e) => setNormalize(e.target.checked)}
                    />
                    <span className="am-slider-round" />
                  </label>
                </div>

                {/* Autoplay continuo */}
                <div className="am-row">
                  <div className="am-row__label">
                    <span className="am-row__name">{t.autoplay}</span>
                    <span className="am-row__desc">{t.autoplayDesc}</span>
                  </div>
                  <label className="am-switch">
                    <input
                      type="checkbox"
                      checked={autoplay}
                      onChange={(e) => setAutoplay(e.target.checked)}
                    />
                    <span className="am-slider-round" />
                  </label>
                </div>

                {/* Visualizer live */}
                <div className="am-row">
                  <div className="am-row__label">
                    <span className="am-row__name">{t.visualizerLabel}</span>
                    <span className="am-row__desc">{t.visualizerDesc}</span>
                  </div>
                  <label className="am-switch">
                    <input
                      type="checkbox"
                      checked={visualizer}
                      onChange={(e) => setVisualizer(e.target.checked)}
                    />
                    <span className="am-slider-round" />
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        className={triggerClass}
        style={variant === 'desktop-fp' ? { right: 118 } : undefined}
        onClick={() => setOpen(true)}
        aria-label={t.audioSettings}
        title={t.audioSettings}
      >
        <Sliders size={variant === 'mobile-fp' ? 22 : 18} />
        {hasActiveFeature && <span className="am-trigger-dot" />}
      </button>

      {modalContent && (typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent)}
    </>
  );
}
