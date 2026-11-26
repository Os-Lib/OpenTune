import { useT } from '../i18n';
import { useCurrentTrack, usePlayer } from '../store/player';
import { Artwork } from './Artwork';
import { ForwardIcon, LogoMark, PauseIcon, PlayIcon } from './Icons';
import './MiniPlayer.css';

/** Mobile mini player anchored above the bottom tab bar; tapping opens the full-screen player. */
export function MiniPlayer() {
  const t = useT();
  const track = useCurrentTrack();
  const isPlaying = usePlayer((s) => s.isPlaying);
  const position = usePlayer((s) => s.position);
  const { togglePlay, next, setFullPlayer } = usePlayer.getState();

  return (
    <div className="miniplayer">
      <button
        type="button"
        className="miniplayer__main"
        disabled={!track}
        onClick={() => track && setFullPlayer(true)}
        aria-label={t.expandPlayer}
      >
        <div className="miniplayer__art">
          {track ? <Artwork art={track.artwork} showText={false} /> : <div className="miniplayer__placeholder"><LogoMark size={22} /></div>}
        </div>
        <div className="miniplayer__info">
          <div className="miniplayer__title ellipsis">{track ? track.title : t.notPlaying}</div>
          {track && <div className="miniplayer__artist ellipsis">{track.artistName}</div>}
        </div>
      </button>
      <button
        type="button"
        className="miniplayer__btn"
        onClick={togglePlay}
        aria-label={isPlaying ? t.pause : t.play}
      >
        {isPlaying ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
      </button>
      <button
        type="button"
        className="miniplayer__btn"
        onClick={() => next()}
        aria-label={t.next}
      >
        <ForwardIcon size={30} />
      </button>
      {track && (
        <div
          className="miniplayer__progress"
          style={{ width: `${track.duration > 0 ? Math.min(100, Math.max(0, (position / track.duration) * 100)) : 0}%` }}
        />
      )}
    </div>
  );
}
