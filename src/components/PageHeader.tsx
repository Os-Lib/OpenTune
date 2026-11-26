import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ListPlus, Shuffle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Artwork as Art, Track } from '../types';
import { useIsMobile } from '../hooks/useMediaQuery';
import { usePlayer } from '../store/player';
import { useT } from '../i18n';
import { Artwork } from './Artwork';
import { PlayIcon } from './Icons';
import { AccountMenu } from './AccountMenu';
import './PageHeader.css';

/** Large page title header; on mobile shows the account menu trigger on the right. */
export function PageTitle({ title, mobileTitle, children }: { title: string; mobileTitle?: string; children?: ReactNode }) {
  const isMobile = useIsMobile();
  return (
    <header className="page-title">
      <h1>{isMobile ? mobileTitle ?? title : title}</h1>
      {children}
      {isMobile && <AccountMenu variant="avatar" size={36} />}
    </header>
  );
}

/** Mobile back navigation bar for detail views. */
export function BackBar() {
  const t = useT();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  if (!isMobile) return null;
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate('/');
  };
  return (
    <button className="back-bar" onClick={goBack}>
      <ChevronLeft size={26} strokeWidth={2.4} /> {t.previous}
    </button>
  );
}

interface CollectionProps {
  artwork: Art;
  title: string;
  subtitle: ReactNode;
  meta: string;
  description?: string;
  tracks: Track[];
}

/** Album / playlist detail header: cover artwork, title, accent artist link, action buttons. */
export function CollectionHeader({ artwork, title, subtitle, meta, description, tracks }: CollectionProps) {
  const t = useT();
  const playTracks = usePlayer((s) => s.playTracks);
  const addTracksToQueue = usePlayer((s) => s.addTracksToQueue);
  const [queuedNotice, setQueuedNotice] = useState(false);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);
  const disabled = tracks.length === 0;

  return (
    <div className="collection">
      <BackBar />
      <Artwork art={artwork} className="collection__art" />
      <div className="collection__info">
        <h1 className="collection__title">{title}</h1>
        <div className="collection__subtitle">{subtitle}</div>
        <div className="collection__meta">{meta}</div>
        {description && <p className="collection__desc">{description}</p>}
        <div className="collection__actions">
          <button
            className="pill-btn"
            disabled={disabled}
            onClick={() => playTracks(tracks, 0, { shuffle: false })}
          >
            <PlayIcon size={14} /> {t.play}
          </button>
          <button
            className="pill-btn secondary"
            disabled={disabled}
            onClick={() => playTracks(tracks, 0, { shuffle: true })}
          >
            <Shuffle size={15} strokeWidth={2.4} /> {t.shuffle}
          </button>
          <button
            className="pill-btn secondary"
            disabled={disabled}
            onClick={() => {
              addTracksToQueue(tracks);
              setQueuedNotice(true);
              if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
              noticeTimerRef.current = setTimeout(() => {
                noticeTimerRef.current = null;
                setQueuedNotice(false);
              }, 2000);
            }}
          >
            <ListPlus size={15} strokeWidth={2.2} /> {queuedNotice ? t.addedToQueue(tracks.length) : t.addToQueue}
          </button>
        </div>
      </div>
    </div>
  );
}
