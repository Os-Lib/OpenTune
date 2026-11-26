import { useState, useRef, useEffect, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ellipsis, Play, Shuffle, ListPlus, Copy } from 'lucide-react';
import { resolveRef, type Pick, type ResolvedRef } from '../data/catalog';
import type { MediaRef } from '../types';
import { usePlayer } from '../store/player';
import { useT } from '../i18n';
import { Artwork } from './Artwork';
import { PlayIcon } from './Icons';
import { copyToClipboard, cx } from '../utils/format';
import './Cards.css';

function PlayOverlay({ r }: { r: ResolvedRef }) {
  const t = useT();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleDown = (e: globalThis.MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('touchstart', handleDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('touchstart', handleDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const play = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!r.tracks.length) {
      navigate(r.href);
      return;
    }
    usePlayer.getState().playTracks(r.tracks, 0);
  };

  const toggleMenu = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuOpen((prev) => !prev);
  };

  return (
    <div className={cx('card-overlay', menuOpen && 'is-menu-open')}>
      <button className="card-overlay__play" onClick={play} aria-label={`${t.play} ${r.title}`}>
        <PlayIcon size={16} />
      </button>
      <button className="card-overlay__more" onClick={toggleMenu} aria-label={t.more}>
        <Ellipsis size={16} />
      </button>
      {menuOpen && (
        <div ref={menuRef} className="card-menu" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          <button onClick={() => {
            setMenuOpen(false);
            if (!r.tracks.length) {
              navigate(r.href);
              return;
            }
            usePlayer.getState().playTracks(r.tracks, 0);
          }}>
            <Play size={14} fill="currentColor" /> {t.play}
          </button>
          <button onClick={() => {
            setMenuOpen(false);
            if (!r.tracks.length) {
              navigate(r.href);
              return;
            }
            usePlayer.getState().playTracks(r.tracks, 0, { shuffle: true });
          }}>
            <Shuffle size={14} /> {t.shuffle}
          </button>
          <button onClick={() => {
            setMenuOpen(false);
            if (!r.tracks.length) {
              navigate(r.href);
              return;
            }
            usePlayer.getState().addTracksToQueue(r.tracks);
          }}>
            <ListPlus size={14} /> {t.addToQueue}
          </button>
          <button onClick={async () => {
            setMenuOpen(false);
            const base = window.location.href.split('#')[0];
            await copyToClipboard(`${base}#${r.href}`);
          }}>
            <Copy size={14} /> {t.share}
          </button>
        </div>
      )}
    </div>
  );
}

/** Tall vertical card with tinted footer band (e.g. "New Music Mix", "R&B Now"). */
export function EditorialCard({ pick }: { pick: Pick }) {
  const r = resolveRef(pick.ref);
  if (!r) return null;
  const c3 = r.artwork.colors?.[2] ?? '#222';
  const [title, ...rest] = (r.caption ?? r.title).split('\n');
  return (
    <div className="ed-card">
      <div className="ed-card__eyebrow ellipsis">{pick.eyebrow}</div>
      <div className="ed-card__box">
        <Link to={r.href} className="ed-card__link" aria-label={r.title}>
          <Artwork art={r.artwork} className="ed-card__art" />
          <div className="ed-card__caption" style={{ background: `color-mix(in srgb, ${c3} 55%, rgba(0,0,0,.35))` }}>
            {rest.length ? (
              <>
                <strong>{title}</strong>
                <span>{rest.join(' ')}</span>
              </>
            ) : (
              <span>{title}</span>
            )}
          </div>
        </Link>
        <PlayOverlay r={r} />
      </div>
    </div>
  );
}

/** Card quadrata standard (album, playlist) o rotonda (artista). */
export function MediaCard({ item }: { item: MediaRef }) {
  const r = resolveRef(item);
  if (!r) return null;
  return (
    <div className={`media-card${r.round ? ' media-card--round' : ''}`}>
      <div className="media-card__art">
        <Link to={r.href} className="media-card__art-link" aria-label={r.title}>
          <Artwork art={r.artwork} round={r.round} />
        </Link>
        {!r.round && <PlayOverlay r={r} />}
      </div>
      <Link to={r.href} className="media-card__meta">
        <div className="media-card__title ellipsis">{r.title}</div>
        {!r.round && <div className="media-card__sub ellipsis">{r.subtitle}</div>}
      </Link>
    </div>
  );
}

/** Wide 16:9 hero card for featured editorial shelves (New, Radio). */
export function WideCard({ pick }: { pick: Pick }) {
  const r = resolveRef(pick.ref);
  if (!r) return null;
  const caption = r.caption?.split('\n')[1];
  return (
    <div className="wide-card">
      <Link to={r.href} className="wide-card__link">
        <div className="wide-card__eyebrow">{pick.eyebrow}</div>
        <div className="wide-card__title ellipsis">{r.title}</div>
        <div className="wide-card__sub ellipsis">{caption ?? r.subtitle}</div>
      </Link>
      <div className="wide-card__box">
        <Link to={r.href} className="wide-card__art-link" aria-label={r.title}>
          <Artwork art={{ ...r.artwork, text: undefined }} className="wide-card__bg" showText={false} />
          <Artwork art={r.artwork} className="wide-card__art" />
        </Link>
        <PlayOverlay r={r} />
      </div>
    </div>
  );
}

export function CategoryTile({ title, colors }: { title: string; colors: [string, string] }) {
  return (
    <Link to={`/search?q=${encodeURIComponent(title)}`} className="cat-tile" style={{ background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]})` }}>
      <span>{title}</span>
    </Link>
  );
}
