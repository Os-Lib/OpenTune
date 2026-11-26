import { useEffect, useRef, useState } from 'react';
import { Ellipsis, ListOrdered, Repeat, Repeat1, Shuffle, Star, Volume1, Volume2, VolumeX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { useCurrentTrack, usePlayer } from '../store/player';
import { useIsFavorite, useSettings } from '../store/settings';
import { cx, formatTime } from '../utils/format';
import { Artwork } from './Artwork';
import { BackwardIcon, ForwardIcon, LogoMark, LyricsIcon, PauseIcon, PlayIcon } from './Icons';
import { Slider } from './Slider';
import { AccountMenu } from './AccountMenu';
import { DevicePicker } from './DevicePicker';
import { AudioSettingsModal } from './AudioSettingsModal';
import { TrackMenu } from './TrackMenu';
import { PipButton } from './PipPlayer';
import { registerTrack } from '../data/catalog';
import './TopBar.css';


export function VolumeControl({ variant = 'default' }: { variant?: 'default' | 'glass' }) {
  const t = useT();
  const volume = usePlayer((s) => s.volume);
  const setVolume = usePlayer((s) => s.setVolume);
  const lastVolRef = useRef(0.7);
  useEffect(() => {
    if (volume > 0) lastVolRef.current = volume;
  }, [volume]);
  const Low = volume === 0 ? VolumeX : Volume1;
  return (
    <div className={cx('volume', `volume--${variant}`)}>
      <button className="volume__icon" onClick={() => setVolume(volume > 0 ? 0 : lastVolRef.current || 0.7)} aria-label={t.volume}>
        <Low size={variant === 'glass' ? 16 : 15} />
      </button>
      <Slider value={volume} onChange={setVolume} label={t.volume} variant={variant} showThumb={variant === 'default'} />
      {variant === 'glass' && <Volume2 size={16} className="volume__icon" />}
    </div>
  );
}

/** Central "LCD" display: artwork, title, artist — album, and seek progress. */
function NowPlayingDisplay() {
  const t = useT();
  const track = useCurrentTrack();
  const position = usePlayer((s) => s.position);
  const seek = usePlayer((s) => s.seek);
  const openFull = usePlayer((s) => s.setFullPlayer);
  const fav = useIsFavorite(track?.id);
  const toggleFav = useSettings((s) => s.toggleFavorite);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrubPos, setScrubPos] = useState<number | null>(null);

  if (!track) {
    return (
      <div className="lcd lcd--empty">
        <LogoMark size={22} style={{ opacity: 0.35 }} />
      </div>
    );
  }

  const duration = track.duration || 1;
  const displayPos = scrubPos ?? position;

  return (
    <>
      <div className="lcd">
        <button className="lcd__art" onClick={() => openFull(true)} aria-label={t.expandPlayer}>
          <Artwork art={track.artwork} showText={false} />
        </button>
        <div className="lcd__body">
          <div className="lcd__info">
            <div className="lcd__title">
              <span className="lcd__title-text ellipsis">{track.title}</span>
              {track.explicit && <span className="explicit">E</span>}
              <button className="lcd__inline-more" onClick={() => setMenuOpen(true)} aria-label={t.more}>
                <Ellipsis size={12} strokeWidth={2.5} />
              </button>
            </div>
            <div className="lcd__sub ellipsis">
              <Link to={`/artist/${track.artistId}`}>{track.artistName}</Link>
              {' — '}
              <Link to={`/album/${track.albumId}`}>{track.albumTitle}</Link>
            </div>
          </div>
          <span className="lcd__time lcd__time--l">{formatTime(displayPos)}</span>
          <span className="lcd__time lcd__time--r">-{formatTime(Math.max(0, duration - displayPos))}</span>
          <Slider
            className="lcd__progress"
            variant="thin"
            showThumb={false}
            value={Math.max(0, Math.min(1, displayPos / duration))}
            onChange={(v) => setScrubPos(v * duration)}
            onCommit={(v) => {
              setScrubPos(null);
              seek(v * duration);
            }}
            label={track.title}
          />
        </div>
        <button
          className={cx('lcd__star', fav && 'is-on')}
          onClick={() => {
            registerTrack(track);
            toggleFav(track.id);
          }}
          aria-label={t.love}
        >
          <Star size={13} fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>
      <TrackMenu track={menuOpen ? track : null} onClose={() => setMenuOpen(false)} />
    </>
  );
}

export function TransportControls({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const t = useT();
  const isPlaying = usePlayer((s) => s.isPlaying);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const { togglePlay, previous, next, toggleShuffle, cycleRepeat } = usePlayer.getState();

  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;
  const big = size === 'lg';
  return (
    <div className={cx('transport', big && 'transport--lg')}>
      <button
        className={cx('transport__mode', shuffle && 'is-on')}
        onClick={toggleShuffle}
        aria-label={t.shuffle}
        aria-pressed={shuffle}
      >
        <Shuffle size={big ? 18 : 15} strokeWidth={2.2} />
      </button>
      <button className="transport__btn" onClick={previous} aria-label={t.previous}>
        <BackwardIcon size={big ? 34 : 22} />
      </button>
      <button className="transport__btn transport__play" onClick={togglePlay} aria-label={isPlaying ? t.pause : t.play}>
        {isPlaying ? <PauseIcon size={big ? 38 : 24} /> : <PlayIcon size={big ? 38 : 24} />}
      </button>
      <button className="transport__btn" onClick={() => next()} aria-label={t.next}>
        <ForwardIcon size={big ? 34 : 22} />
      </button>
      <button
        className={cx('transport__mode', repeat !== 'off' && 'is-on')}
        onClick={cycleRepeat}
        aria-label={t.repeat}
      >
        <RepeatIcon size={big ? 18 : 15} strokeWidth={2.2} />
      </button>
    </div>
  );
}

export function TopBar() {
  const t = useT();
  const lyricsOpen = usePlayer((s) => s.fullPlayerOpen && s.lyricsOpen);
  const queueOpen = usePlayer((s) => s.queueOpen);
  const hasTrack = usePlayer((s) => s.queue.length > 0);
  const { setFullPlayer, setLyrics, setQueueOpen } = usePlayer.getState();

  return (
    <header className="topbar">
      <TransportControls />
      <NowPlayingDisplay />
      <div className="topbar__right">
        <VolumeControl />
        <button
          className={cx('icon-btn', lyricsOpen && 'is-active')}
          disabled={!hasTrack}
          onClick={() => {
            setLyrics(true);
            setFullPlayer(!lyricsOpen);
          }}
          aria-label={t.lyrics}
        >
          <LyricsIcon size={18} />
        </button>
        <button
          className={cx('icon-btn', queueOpen && 'is-active')}
          data-queue-toggle="true"
          onClick={() => setQueueOpen(!queueOpen)}
          aria-label={t.queue}
        >
          <ListOrdered size={18} />
        </button>
        <DevicePicker />
        <AudioSettingsModal />
        <PipButton />
        <AccountMenu variant="avatar" />
      </div>
    </header>
  );
}

