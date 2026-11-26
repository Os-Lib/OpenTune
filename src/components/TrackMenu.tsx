import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  Copy,
  Disc3,
  FolderPlus,
  ListEnd,
  ListPlus,
  Play,
  Plus,
  Radio,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import type { Track } from '../types';
import { usePlayer } from '../store/player';
import { useIsFavorite, useSettings } from '../store/settings';
import { useLibrary } from '../store/library';
import { registerTrack } from '../data/catalog';
import { useT } from '../i18n';
import { copyToClipboard } from '../utils/format';
import { Artwork } from './Artwork';
import './TrackMenu.css';

interface Props {
  track: Track | null;
  playlistId?: string;
  onClose: () => void;
}

export function TrackMenu({ track, playlistId, onClose }: Props) {
  const t = useT();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState<'main' | 'playlist'>('main');
  const [showNewPlInput, setShowNewPlInput] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [notification, setNotification] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const playTracks = usePlayer((s) => s.playTracks);
  const startTrackRadio = usePlayer((s) => s.startTrackRadio);
  const playNext = usePlayer((s) => s.playNext);
  const addToQueue = usePlayer((s) => s.addToQueue);

  const isFav = useIsFavorite(track?.id);
  const toggleFav = useSettings((s) => s.toggleFavorite);

  const userPlaylists = useLibrary((s) => s.userPlaylists);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const addTrackToPlaylist = useLibrary((s) => s.addTrackToPlaylist);
  const removeTrackFromPlaylist = useLibrary((s) => s.removeTrackFromPlaylist);

  // Reset state on open/close
  useEffect(() => {
    setView('main');
    setShowNewPlInput(false);
    setNewTitle('');
    setNotification(null);
  }, [track]);

  // Close on Escape key
  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  if (!track) return null;

  const notifyAndClose = (msg: string) => {
    setNotification(msg);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 700);
  };

  const handlePlayNow = () => {
    playTracks([track]);
    onClose();
  };

  const handlePlayNext = () => {
    playNext(track);
    onClose();
  };

  const handleAddToQueue = () => {
    addToQueue(track);
    onClose();
  };

  const handleStartRadio = () => {
    startTrackRadio(track).catch(() => {});
    onClose();
  };

  const handleToggleFavorite = () => {
    registerTrack(track);
    toggleFav(track.id);
  };

  const handleGoToArtist = () => {
    onClose();
    if (track.artistId) {
      navigate(`/artist/${track.artistId}`);
    }
  };

  const handleGoToAlbum = () => {
    onClose();
    if (track.albumId) {
      navigate(`/album/${track.albumId}`);
    }
  };

  const handleRemoveFromThisPlaylist = () => {
    if (playlistId) {
      removeTrackFromPlaylist(playlistId, track.id);
      notifyAndClose(t.removeFromPlaylist);
    }
  };

  const handleSelectPlaylist = (plId: string, title: string) => {
    const success = addTrackToPlaylist(plId, track);
    notifyAndClose(t.addedToPlaylist(title) + (success ? '' : ' ✓'));
  };

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const pl = createPlaylist(newTitle.trim(), '', [track]);
    notifyAndClose(t.addedToPlaylist(pl.title));
  };

  const handleCopy = async () => {
    const text = `${track.title} - ${track.artistName}`;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        setCopied(false);
        onClose();
      }, 700);
    } else {
      notifyAndClose(t.copyFailed);
    }
  };

  return (
    <div className="track-menu-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="track-menu" onClick={(e) => e.stopPropagation()}>
        {/* Header with cover artwork and track metadata */}
        <div className="tm-header">
          <div className="tm-header__art">
            <Artwork art={track.artwork} showText={false} />
          </div>
          <div className="tm-header__info">
            <div className="tm-header__title ellipsis">{track.title}</div>
            <div className="tm-header__sub ellipsis">
              {track.artistName} · {track.albumTitle}
            </div>
          </div>
          <button
            className={`tm-header__fav ${isFav ? 'is-fav' : ''}`}
            onClick={handleToggleFavorite}
            aria-label={isFav ? t.love : t.favoriteSongs}
          >
            <Star size={20} fill={isFav ? 'currentColor' : 'none'} strokeWidth={2} />
          </button>
        </div>

        {notification && <div className="tm-toast">{notification}</div>}

        {view === 'main' ? (
          <div className="tm-actions">
            <button className="tm-item" onClick={handlePlayNow}>
              <div className="tm-item__label">
                <span className="tm-item__icon">
                  <Play size={18} fill="currentColor" />
                </span>
                <span>{t.play}</span>
              </div>
            </button>

            <button className="tm-item" onClick={handlePlayNext}>
              <div className="tm-item__label">
                <span className="tm-item__icon">
                  <ListPlus size={18} />
                </span>
                <span>{t.playNext}</span>
              </div>
            </button>

            <button className="tm-item" onClick={handleAddToQueue}>
              <div className="tm-item__label">
                <span className="tm-item__icon">
                  <ListEnd size={18} />
                </span>
                <span>{t.addToQueue}</span>
              </div>
            </button>

            <button className="tm-item" onClick={handleStartRadio}>
              <div className="tm-item__label">
                <span className="tm-item__icon">
                  <Radio size={18} />
                </span>
                <span>{t.startRadio}</span>
              </div>
            </button>

            <button className="tm-item" onClick={() => setView('playlist')}>
              <div className="tm-item__label">
                <span className="tm-item__icon">
                  <FolderPlus size={18} />
                </span>
                <span>{t.addToPlaylist}</span>
              </div>
            </button>

            {playlistId && (
              <button className="tm-item tm-item--danger" onClick={handleRemoveFromThisPlaylist}>
                <div className="tm-item__label">
                  <span className="tm-item__icon">
                    <Trash2 size={18} />
                  </span>
                  <span>{t.removeFromPlaylist}</span>
                </div>
              </button>
            )}

            <button className="tm-item" onClick={handleToggleFavorite}>
              <div className="tm-item__label">
                <span className="tm-item__icon">
                  <Star size={18} fill={isFav ? 'currentColor' : 'none'} />
                </span>
                <span>{isFav ? t.unlove : t.love}</span>
              </div>
            </button>

            {track.artistId && (
              <button className="tm-item" onClick={handleGoToArtist}>
                <div className="tm-item__label">
                  <span className="tm-item__icon">
                    <User size={18} />
                  </span>
                  <span>{t.goToArtist}</span>
                </div>
              </button>
            )}

            {track.albumId && (
              <button className="tm-item" onClick={handleGoToAlbum}>
                <div className="tm-item__label">
                  <span className="tm-item__icon">
                    <Disc3 size={18} />
                  </span>
                  <span>{t.goToAlbum}</span>
                </div>
              </button>
            )}

            <button className="tm-item" onClick={handleCopy}>
              <div className="tm-item__label">
                <span className="tm-item__icon">
                  {copied ? <Check size={18} color="#30d158" /> : <Copy size={18} />}
                </span>
                <span>{copied ? t.copied : t.copyInfo}</span>
              </div>
            </button>
          </div>
        ) : (
          <div className="tm-subview">
            <div className="tm-subhead">
              <button className="tm-subhead__back" onClick={() => setView('main')}>
                <ChevronLeft size={18} /> {t.previous}
              </button>
              <span className="tm-subhead__title">{t.addToPlaylist}</span>
              <div style={{ width: 50 }} />
            </div>

            {showNewPlInput ? (
              <form onSubmit={handleCreateAndAdd} className="tm-input-box">
                <input
                  type="text"
                  autoFocus
                  className="tm-input"
                  placeholder={t.playlistNamePrompt}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
                <button type="submit" className="tm-btn-create" disabled={!newTitle.trim()}>
                  {t.create}
                </button>
              </form>
            ) : (
              <div className="tm-actions">
                <button className="tm-item" onClick={() => setShowNewPlInput(true)}>
                  <div className="tm-item__label">
                    <span className="tm-item__icon">
                      <Plus size={18} />
                    </span>
                    <span style={{ fontWeight: 600 }}>{t.newPlaylist}</span>
                  </div>
                </button>
              </div>
            )}

            <div className="tm-actions" style={{ maxHeight: 220, overflowY: 'auto' }}>
              {userPlaylists.map((pl) => {
                const already = pl.trackIds.includes(track.id);
                return (
                  <button
                    key={pl.id}
                    className="tm-item"
                    onClick={() => handleSelectPlaylist(pl.id, pl.title)}
                  >
                    <div className="tm-item__label">
                      <span className="tm-item__icon">
                        <FolderPlus size={18} />
                      </span>
                      <span>{pl.title}</span>
                    </div>
                    {already && <span className="tm-badge">✓</span>}
                  </button>
                );
              })}
              {userPlaylists.length === 0 && !showNewPlInput && (
                <div style={{ padding: '16px', fontSize: 13, color: 'var(--text-2)', textAlign: 'center' }}>
                  {t.emptyLibrary}
                </div>
              )}
            </div>
          </div>
        )}

        <button className="tm-cancel" onClick={onClose}>
          {t.cancel}
        </button>
      </div>
    </div>
  );
}

