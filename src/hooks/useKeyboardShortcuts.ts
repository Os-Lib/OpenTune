import { useEffect } from 'react';
import { create } from 'zustand';
import { usePlayer } from '../store/player';
import { useAudioSettings } from '../store/audioSettings';
import { formatTime } from '../utils/format';
import { getT } from '../i18n';

interface ShortcutsState {
  isHelpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  toggleHelp: () => void;
  hudMessage: string | null;
  showHud: (msg: string) => void;
}

let hudTimer: NodeJS.Timeout | number | null = null;
let lastNonZeroVolume = 0.7;

export const useShortcutsStore = create<ShortcutsState>((set) => ({
  isHelpOpen: false,
  setHelpOpen: (isHelpOpen) => set({ isHelpOpen }),
  toggleHelp: () => set((s) => ({ isHelpOpen: !s.isHelpOpen })),
  hudMessage: null,
  showHud: (msg: string) => {
    if (hudTimer) clearTimeout(hudTimer);
    set({ hudMessage: msg });
    hudTimer = setTimeout(() => {
      set({ hudMessage: null });
    }, 1800);
  },
}));

export function useKeyboardShortcuts() {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Ignore typing inside form inputs and select menus
      if (target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }

      const p = usePlayer.getState();
      const audio = useAudioSettings.getState();
      const shortcuts = useShortcutsStore.getState();
      const tr = getT();
      const hasModalOpen = Boolean(
        document.querySelector('.audio-modal-backdrop, .device-picker-backdrop, .track-menu-backdrop, .namedlg-overlay'),
      );

      // '?' toggles the keyboard shortcuts guide
      if (e.key === '?' || (e.shiftKey && e.code === 'Slash')) {
        if (hasModalOpen) return;
        e.preventDefault();
        shortcuts.toggleHelp();
        return;
      }

      // Esc closes modals and full-screen overlays
      if (e.code === 'Escape') {
        if (hasModalOpen) return;
        if (shortcuts.isHelpOpen) {
          shortcuts.setHelpOpen(false);
          return;
        }
        if (p.fullPlayerOpen) {
          p.setFullPlayer(false);
          return;
        }
        if (p.queueOpen) {
          p.setQueueOpen(false);
          return;
        }
        return;
      }

      if (hasModalOpen || shortcuts.isHelpOpen) return;

      // Focus search input with '/' or Ctrl/Cmd + K
      if ((e.code === 'Slash' && !e.shiftKey && !e.ctrlKey && !e.metaKey) ||
          ((e.ctrlKey || e.metaKey) && e.code === 'KeyK')) {
        e.preventDefault();
        const searchInput = document.querySelector<HTMLInputElement>('input[type="search"]');
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        } else {
          window.location.hash = '#/search';
          setTimeout(() => {
            const el = document.querySelector<HTMLInputElement>('input[type="search"]');
            if (el) {
              el.focus();
              el.select();
            }
          }, 80);
        }
        return;
      }

      // Space: Play / Pause (do not intercept focused buttons/links/controls)
      if (e.code === 'Space') {
        if (target.closest('button, a, [role="button"], [role="menuitem"], [role="option"], [role="tab"]')) {
          return;
        }
        e.preventDefault();
        p.togglePlay();
        return;
      }

      // Ignore arrows when focus is on a slider (seek bar / volume) to prevent double jumps
      const onSlider = Boolean(target.closest('[role="slider"]'));

      // Next / previous track with Shift or Ctrl/Cmd + Arrows
      if (e.code === 'ArrowRight' && (e.shiftKey || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        p.next();
        return;
      }
      if (e.code === 'ArrowLeft' && (e.shiftKey || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        p.previous();
        return;
      }

      if (onSlider) return;

      // Seek forward / backward 10 seconds with unmodified Arrow keys
      if (e.code === 'ArrowRight' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const cur = p.current();
        if (!cur) return;
        e.preventDefault();
        const max = cur.duration || 9999;
        const targetPos = Math.min(max, p.position + 10);
        p.seek(targetPos);
        shortcuts.showHud(`${tr.hudSeekForward} (${formatTime(targetPos)})`);
        return;
      }
      if (e.code === 'ArrowLeft' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const cur = p.current();
        if (!cur) return;
        e.preventDefault();
        const targetPos = Math.max(0, p.position - 10);
        p.seek(targetPos);
        shortcuts.showHud(`${tr.hudSeekBack} (${formatTime(targetPos)})`);
        return;
      }

      // Volume up / down +/- 5%
      if (e.code === 'ArrowUp' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const newVol = Math.min(1, +(p.volume + 0.05).toFixed(2));
        p.setVolume(newVol);
        shortcuts.showHud(`${tr.volume} ${Math.round(newVol * 100)}%`);
        return;
      }
      if (e.code === 'ArrowDown' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const newVol = Math.max(0, +(p.volume - 0.05).toFixed(2));
        p.setVolume(newVol);
        shortcuts.showHud(`${tr.volume} ${Math.round(newVol * 100)}%`);
        return;
      }

      // No modifiers allowed for the single-key shortcuts below
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // M: Mute / Unmute
      if (e.code === 'KeyM') {
        e.preventDefault();
        if (p.volume > 0) {
          lastNonZeroVolume = p.volume;
          p.setVolume(0);
          shortcuts.showHud(tr.hudMute);
        } else {
          const restored = lastNonZeroVolume || 0.7;
          p.setVolume(restored);
          shortcuts.showHud(`${tr.volume} ${Math.round(restored * 100)}%`);
        }
        return;
      }

      // L: Toggle Lyrics inside Full Player
      if (e.code === 'KeyL') {
        if (!p.fullPlayerOpen && p.queue.length === 0) return;
        e.preventDefault();
        if (p.fullPlayerOpen) {
          p.setLyrics(!p.lyricsOpen);
        } else {
          p.setLyrics(true);
          p.setFullPlayer(true);
        }
        return;
      }

      // F: Toggle Full Player
      if (e.code === 'KeyF') {
        if (!p.fullPlayerOpen && p.queue.length === 0) return;
        e.preventDefault();
        p.setFullPlayer(!p.fullPlayerOpen);
        return;
      }

      // Q: Toggle Queue
      if (e.code === 'KeyQ') {
        e.preventDefault();
        p.setQueueOpen(!p.queueOpen);
        return;
      }

      // S: Toggle Shuffle
      if (e.code === 'KeyS') {
        e.preventDefault();
        p.toggleShuffle();
        const nextShuffle = !p.shuffle;
        shortcuts.showHud(`${tr.shuffle}: ${nextShuffle ? 'ON' : 'OFF'}`);
        return;
      }

      // R: Cycle Repeat
      if (e.code === 'KeyR') {
        e.preventDefault();
        p.cycleRepeat();
        const rep = p.repeat === 'off' ? 'all' : p.repeat === 'all' ? 'one' : 'off';
        shortcuts.showHud(rep === 'all' ? tr.repeatAll : rep === 'one' ? tr.repeatOne : tr.repeatOff);
        return;
      }

      // K: Karaoke
      if (e.code === 'KeyK') {
        e.preventDefault();
        audio.toggleVocalRemover();
        const nextKaraoke = !audio.vocalRemover;
        shortcuts.showHud(`${tr.karaokeMode.split(' (')[0]}: ${nextKaraoke ? 'ON' : 'OFF'}`);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
