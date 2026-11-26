import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PictureInPicture2, Play, Pause, SkipBack, SkipForward, Music } from 'lucide-react';
import { useCurrentTrack, usePlayer } from '../store/player';
import { formatTime } from '../utils/format';
import { useT } from '../i18n';
import './PipPlayer.css';

interface PipContentProps {
  onClose: () => void;
}

function PipContent({ onClose: _onClose }: PipContentProps) {
  const t = useT();
  const track = useCurrentTrack();
  const isPlaying = usePlayer((s) => s.isPlaying);
  const position = usePlayer((s) => s.position);
  const duration = track?.duration || 1;
  const togglePlay = usePlayer((s) => s.togglePlay);
  const next = usePlayer((s) => s.next);
  const previous = usePlayer((s) => s.previous);
  const seek = usePlayer((s) => s.seek);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [track?.id, track?.artwork.image]);

  const progressPercent = Math.max(0, Math.min(100, (position / duration) * 100));

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seek(ratio * duration);
  };

  return (
    <div className="pip-miniplayer">
      <div className="pip-top">
        <div className="pip-art">
          {track?.artwork.image && !imgFailed ? (
            <img src={track.artwork.image} alt={track.title} referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
          ) : (
            <Music size={24} color="#666" />
          )}
        </div>
        <div className="pip-meta">
          <div className="pip-title">{track?.title || t.notPlaying}</div>
          <div className="pip-artist">{track?.artistName || t.appName}</div>
        </div>
      </div>

      <div className="pip-controls">
        <button className="pip-btn" onClick={previous} aria-label={t.previous}>
          <SkipBack size={18} fill="currentColor" />
        </button>
        <button className="pip-btn pip-btn--play" onClick={togglePlay} aria-label={isPlaying ? t.pause : t.play}>
          {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />}
        </button>
        <button className="pip-btn" onClick={() => next()} aria-label={t.next}>
          <SkipForward size={18} fill="currentColor" />
        </button>
      </div>

      <div className="pip-progress-row">
        <span>{formatTime(position)}</span>
        <div className="pip-progress-bar" onClick={handleProgressBarClick}>
          <div className="pip-progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
        <span>-{formatTime(Math.max(0, duration - position))}</span>
      </div>
    </div>
  );
}

export function PipButton() {
  const t = useT();
  const track = useCurrentTrack();
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [videoPipActive, setVideoPipActive] = useState(false);
  const fallbackVideoRef = useRef<HTMLVideoElement | null>(null);
  const fallbackStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        try {
          pipWindow.close();
        } catch (_) {}
      }
      if (fallbackStreamRef.current) {
        fallbackStreamRef.current.getTracks().forEach((t) => t.stop());
        fallbackStreamRef.current = null;
      }
    };
  }, [pipWindow]);

  const hasDocPip = typeof window !== 'undefined' && 'documentPictureInPicture' in window;
  const hasVideoPip = typeof document !== 'undefined' && 'pictureInPictureEnabled' in document;

  // Hide the PiP toggle when neither PiP API is supported
  if (!hasDocPip && !hasVideoPip) {
    return null;
  }

  const togglePip = async () => {
    // If a Document PiP window is already open, close it
    if (pipWindow) {
      pipWindow.close();
      setPipWindow(null);
      setContainer(null);
      return;
    }

    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch (_) {}
      setVideoPipActive(false);
      return;
    }

    // 1. Try Document Picture-in-Picture API
    if (hasDocPip) {
      try {
        const docPip = (window as any).documentPictureInPicture;
        const win: Window = await docPip.requestWindow({
          width: 340,
          height: 165,
        });

        // Copy stylesheets and CSS links into the new PiP window
        [...document.styleSheets].forEach((sheet) => {
          try {
            if (sheet.cssRules) {
              const style = win.document.createElement('style');
              style.textContent = [...sheet.cssRules].map((r) => r.cssText).join('\n');
              win.document.head.appendChild(style);
            }
          } catch (_) {
            if (sheet.href) {
              const link = win.document.createElement('link');
              link.rel = 'stylesheet';
              link.href = sheet.href;
              win.document.head.appendChild(link);
            }
          }
        });

        // Copy inline styles injected by Vite/React
        document.querySelectorAll('style').forEach((st) => {
          win.document.head.appendChild(st.cloneNode(true));
        });

        win.document.body.style.margin = '0';
        win.document.body.style.padding = '0';
        win.document.body.style.background = '#141416';
        win.document.body.style.overflow = 'hidden';

        const rootEl = win.document.createElement('div');
        rootEl.id = 'pip-portal-root';
        win.document.body.appendChild(rootEl);

        win.addEventListener('pagehide', () => {
          setPipWindow(null);
          setContainer(null);
        });

        setPipWindow(win);
        setContainer(rootEl);
        return;
      } catch (err) {
        console.warn('Document PiP request failed, falling back to Video PiP', err);
      }
    }

    // 2. Fallback: Canvas stream verso Video PiP standard
    if (hasVideoPip && track) {
      try {
        if (!fallbackVideoRef.current) {
          const video = document.createElement('video');
          video.muted = true;
          video.playsInline = true;
          video.addEventListener('enterpictureinpicture', () => {
            setVideoPipActive(true);
          });
          video.addEventListener('leavepictureinpicture', () => {
            setVideoPipActive(false);
            if (fallbackStreamRef.current) {
              fallbackStreamRef.current.getTracks().forEach((t) => t.stop());
              fallbackStreamRef.current = null;
            }
            video.srcObject = null;
          });
          fallbackVideoRef.current = video;
        }

        const video = fallbackVideoRef.current;

        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        const drawCard = (img?: HTMLImageElement) => {
          if (!ctx) return;
          const grad = ctx.createLinearGradient(0, 0, 512, 512);
          grad.addColorStop(0, track.artwork.colors?.[0] || '#1f1f23');
          grad.addColorStop(1, track.artwork.colors?.[1] || '#141416');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 512, 512);
          if (img) {
            ctx.drawImage(img, 64, 32, 384, 384);
          }
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 26px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(track.title.slice(0, 36), 256, 452);
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.font = '20px sans-serif';
          ctx.fillText(track.artistName.slice(0, 36), 256, 486);
        };

        drawCard();
        if (track.artwork.image) {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            const done = () => resolve();
            img.onload = () => {
              drawCard(img);
              done();
            };
            img.onerror = done;
            setTimeout(done, 1200);
            img.src = track.artwork.image!;
          });
        }

        if (fallbackStreamRef.current) {
          fallbackStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        const stream: MediaStream | null = (canvas as any).captureStream ? (canvas as any).captureStream(5) : null;
        if (stream) {
          fallbackStreamRef.current = stream;
          video.srcObject = stream;
          await video.play();
          await video.requestPictureInPicture();
        }
      } catch (e) {
        console.warn('Fallback Video PiP error', e);
      }
    }
  };

  return (
    <>
      <button
        className={`icon-btn ${pipWindow || videoPipActive ? 'is-active' : ''}`}
        disabled={!track && !pipWindow && !videoPipActive}
        onClick={togglePip}
        title={t.miniPlayer}
        aria-label={t.miniPlayer}
      >
        <PictureInPicture2 size={18} />
      </button>

      {pipWindow && container && createPortal(
        <PipContent onClose={() => pipWindow.close()} />,
        container
      )}
    </>
  );
}
