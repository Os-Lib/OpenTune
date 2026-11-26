import { useRef, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ListPlus, X } from 'lucide-react';
import { useT } from '../i18n';
import { usePlayer } from '../store/player';
import { useLibrary } from '../store/library';
import { cx, formatTime } from '../utils/format';
import { Artwork } from './Artwork';
import { NowPlayingBars } from './NowPlayingBars';
import { NameDialog } from './NameDialog';
import './QueuePanel.css';

/** "Up Next" queue panel shared between desktop sidebar drawer and mobile full player. */
export function QueueList({ dark }: { dark?: boolean }) {
  const t = useT();
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const jumpTo = usePlayer((s) => s.jumpTo);
  const moveInQueue = usePlayer((s) => s.moveInQueue);
  const removeFromQueue = usePlayer((s) => s.removeFromQueue);

  if (!queue.length) return <div className="queue__empty">{t.notPlaying}</div>;

  return (
    <div className={cx('queue__list', dark && 'queue__list--dark')}>
      {queue.map((tr, i) => (
        <div key={`${tr.id}-${i}`}>
          {i === index + 1 && <div className="queue__heading">{t.upNext}</div>}
          <div className={cx('queue__row', i === index && 'is-current', i < index && 'is-past')}>
            <button
              type="button"
              className="queue__main"
              onClick={() => jumpTo(i)}
            >
              <div className="queue__art">
                <Artwork art={tr.artwork} showText={false} />
                {i === index && <span className="queue__bars"><NowPlayingBars playing={isPlaying} /></span>}
              </div>
              <div className="queue__text">
                <div className="ellipsis queue__title">{tr.title}</div>
                <div className="ellipsis queue__sub">{tr.artistName}</div>
              </div>
              <span className="queue__dur">{formatTime(tr.duration)}</span>
            </button>
            <div className="queue__actions">
              {i > 0 && (
                <button
                  type="button"
                  className="queue__action-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveInQueue(i, i - 1);
                  }}
                  aria-label={t.moveUp}
                  title={t.moveUp}
                >
                  <ChevronUp size={13} strokeWidth={2.3} />
                </button>
              )}
              {i < queue.length - 1 && (
                <button
                  type="button"
                  className="queue__action-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveInQueue(i, i + 1);
                  }}
                  aria-label={t.moveDown}
                  title={t.moveDown}
                >
                  <ChevronDown size={13} strokeWidth={2.3} />
                </button>
              )}
              <button
                type="button"
                className="queue__action-btn queue__remove"
                onClick={(e) => {
                  e.stopPropagation();
                  removeFromQueue(i);
                }}
                aria-label={t.removeFromQueue}
                title={t.removeFromQueue}
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function QueuePanel() {
  const t = useT();
  const open = usePlayer((s) => s.queueOpen);
  const queue = usePlayer((s) => s.queue);
  const setOpen = usePlayer((s) => s.setQueueOpen);
  const clearQueue = usePlayer((s) => s.clearQueue);
  const createPlaylist = useLibrary((s) => s.createPlaylist);
  const panelRef = useRef<HTMLElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveDlgOpen, setSaveDlgOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || target.closest('[data-queue-toggle="true"]') || target.closest('.namedlg-overlay')) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('mousedown', handleDown);
    return () => document.removeEventListener('mousedown', handleDown);
  }, [open, setOpen]);

  return (
    <>
      <aside ref={panelRef} className={cx('queue-panel', open && 'is-open')} aria-hidden={!open}>
        <div className="queue-panel__head">
          <h2>{t.queue}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {queue.length > 0 && (
              <button
                className="icon-btn"
                onClick={() => setSaveDlgOpen(true)}
                aria-label={t.saveAsPlaylist}
                title={t.saveAsPlaylist}
              >
                <ListPlus size={17} />
              </button>
            )}
            {queue.length > 1 && (
              <button className="queue-panel__clear" onClick={clearQueue}>
                {t.clearQueue}
              </button>
            )}
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label={t.close}>
              <X size={18} />
            </button>
          </div>
        </div>
        {toast && <div className="queue-panel__toast">{toast}</div>}
        <QueueList />
      </aside>
      <NameDialog
        isOpen={saveDlgOpen}
        title={t.saveAsPlaylist}
        initialValue={t.defaultQueuePlaylistName}
        placeholder={t.playlistNamePrompt}
        confirmText={t.save}
        onConfirm={(name) => {
          createPlaylist(name, '', queue);
          setSaveDlgOpen(false);
          setToast(t.savedPlaylistToast(name));
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          toastTimerRef.current = setTimeout(() => {
            toastTimerRef.current = null;
            setToast(null);
          }, 2600);
        }}
        onCancel={() => setSaveDlgOpen(false)}
      />
    </>
  );
}
