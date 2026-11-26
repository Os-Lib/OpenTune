import { useState } from 'react';
import { ChevronDown, ChevronUp, Ellipsis, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Track } from '../types';
import { usePlayer } from '../store/player';
import { useLibrary } from '../store/library';
import { useSettings } from '../store/settings';
import { cx, formatTime } from '../utils/format';
import { useT } from '../i18n';
import { Artwork } from './Artwork';
import { PlayIcon } from './Icons';
import { NowPlayingBars } from './NowPlayingBars';
import { TrackMenu } from './TrackMenu';
import './TrackList.css';

interface Props {
  tracks: Track[];
  /** "album": numeri di traccia. "playlist": copertine + artista + album. */
  variant?: 'album' | 'playlist' | 'compact';
  showHeader?: boolean;
  playlistId?: string;
}

export function TrackList({ tracks, variant = 'album', showHeader, playlistId }: Props) {
  const t = useT();
  const [menuTrack, setMenuTrack] = useState<Track | null>(null);
  const currentId = usePlayer((s) => s.queue[s.index]?.id);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const favorites = useSettings((s) => s.favorites);
  const playTracks = usePlayer((s) => s.playTracks);
  const isUserPlaylist = useLibrary((s) => Boolean(playlistId && s.userPlaylists.some((p) => p.id === playlistId)));
  const moveTrackInPlaylist = useLibrary((s) => s.moveTrackInPlaylist);
  const isAlbum = variant === 'album';

  return (
    <div className={cx('tracklist', `tracklist--${variant}`)} role="list">
      {showHeader && !isAlbum && (
        <div className="tl-row tl-row--header" aria-hidden>
          <span className="tl-lead" />
          <span className="tl-title">{t.songs}</span>
          <span className="tl-artist">{t.artists}</span>
          <span className="tl-album">{t.albums}</span>
          <span className="tl-dur">⏱</span>
          <span className="tl-more" />
        </div>
      )}
      {tracks.map((tr, i) => {
        const current = tr.id === currentId;
        const fav = favorites.includes(tr.id);
        return (
          <div
            key={`${tr.id}-${i}`}
            role="listitem"
            className={cx('tl-row', current && 'is-current')}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest('a, button')) {
                playTracks(tracks, i);
              }
            }}
          >
            <span className="tl-lead">
              {isAlbum ? (
                <span className="tl-num">{current ? <NowPlayingBars playing={isPlaying} /> : tr.trackNumber ?? i + 1}</span>
              ) : (
                <span className="tl-art">
                  <Artwork art={tr.artwork} showText={false} />
                  {current && (
                    <span className="tl-art__bars">
                      <NowPlayingBars playing={isPlaying} />
                    </span>
                  )}
                </span>
              )}
              <button className="tl-play" onClick={() => playTracks(tracks, i)} aria-label={`${t.play} ${tr.title}`}>
                <PlayIcon size={isAlbum ? 13 : 16} />
              </button>
            </span>
            <span className="tl-title">
              <span className="tl-title__name ellipsis">
                {tr.title}
                {tr.explicit && <span className="explicit">E</span>}
              </span>
              {!isAlbum && (
                <Link to={`/artist/${tr.artistId}`} className="tl-title__artist ellipsis">
                  {tr.artistName}
                </Link>
              )}
            </span>
            {!isAlbum && (
              <>
                <Link to={`/artist/${tr.artistId}`} className="tl-artist ellipsis">
                  {tr.artistName}
                </Link>
                <Link to={`/album/${tr.albumId}`} className="tl-album ellipsis">
                  {tr.albumTitle}
                </Link>
              </>
            )}
            <span className="tl-dur">
              {fav && <Star size={11} fill="currentColor" className="tl-fav" />}
              {formatTime(tr.duration)}
            </span>
            <span className="tl-actions">
              {isUserPlaylist && playlistId && tracks.length > 1 && (
                <>
                  <button
                    type="button"
                    className="tl-reorder"
                    disabled={i === 0}
                    aria-label={t.moveUp}
                    title={t.moveUp}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveTrackInPlaylist(playlistId, i, i - 1);
                    }}
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="tl-reorder"
                    disabled={i === tracks.length - 1}
                    aria-label={t.moveDown}
                    title={t.moveDown}
                    onClick={(e) => {
                      e.stopPropagation();
                      moveTrackInPlaylist(playlistId, i, i + 1);
                    }}
                  >
                    <ChevronDown size={14} />
                  </button>
                </>
              )}
              <button
                type="button"
                className="tl-more"
                aria-label={t.more}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuTrack(tr);
                }}
              >
                <Ellipsis size={16} />
              </button>
            </span>
          </div>
        );
      })}
      <TrackMenu track={menuTrack} playlistId={playlistId} onClose={() => setMenuTrack(null)} />
    </div>
  );
}
