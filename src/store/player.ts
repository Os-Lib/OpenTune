/**
 * Global player state (queue, playback, volume, etc.).
 * System media controls live in src/hooks/usePlaybackEngine.ts
 * and the web audio engine lives in src/components/AudioEngine.tsx.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Track } from '../types';
import { useAudioSettings } from './audioSettings';
import { registerTrack } from '../data/catalog';
import { resolveYouTubeVideoId } from '../services/youtube';
import { buildResilientArtwork, stringToColors } from '../services/musicSearch';

let radioFetchInflight = false;
let radioFetchSeq = 0;

function mapRadioTrack(yt: any): Track {
  const artist = yt.artistName || 'Artist';
  const title = yt.title || 'Track';
  const tr: Track = {
    id: yt.id,
    title,
    artistId: `yt-artist-${encodeURIComponent(artist)}`,
    artistName: artist,
    albumId: `yt-album-${encodeURIComponent(yt.albumTitle || title)}`,
    albumTitle: yt.albumTitle || title,
    duration: yt.duration || 180,
    artwork: buildResilientArtwork(stringToColors(`${artist} ${title}`), {
      primaryUrl: yt.artworkUrl,
      videoId: yt.videoId,
      queryHint: `${title} ${artist}`,
      pattern: 'mesh',
    }),
    explicit: false,
    videoId: yt.videoId,
  };
  registerTrack(tr);
  return tr;
}

export type RepeatMode = 'off' | 'all' | 'one';

interface PlayerState {
  queue: Track[];
  /** Original track order (used to restore order when shuffle is disabled). */
  originalQueue: Track[];
  index: number;
  isPlaying: boolean;
  position: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  fullPlayerOpen: boolean;
  lyricsOpen: boolean;
  queueOpen: boolean;
  /** Timestamp (ms) when playback will stop (sleep timer), or null. */
  sleepEndAt: number | null;
  /** If true, playback stops after the current track finishes instead of advancing. */
  sleepEndOfTrack: boolean;
  /** A-B loop marker points in seconds (null = disabled). */
  abLoopStart: number | null;
  abLoopEnd: number | null;
  /**
   * OpenTune Connect: true when this device acts as a remote control for another device.
   * In this state, the local audio engine stays muted and does not advance position.
   */
  remoteControlling: boolean;

  current: () => Track | undefined;
  playTracks: (tracks: Track[], startIndex?: number, opts?: { shuffle?: boolean }) => void;
  startTrackRadio: (track: Track) => Promise<boolean>;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  addTracksToQueue: (tracks: Track[]) => void;
  moveInQueue: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (removeIndex: number) => void;
  clearQueue: () => void;
  setSleepTimer: (mode: number | 'track' | null) => void;
  setAbPointA: () => void;
  setAbPointB: () => void;
  clearAbLoop: () => void;
  togglePlay: () => void;
  next: (auto?: boolean) => void;
  previous: () => void;
  seekTarget: number | null;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  jumpTo: (index: number) => void;
  tick: (delta: number) => void;
  setFullPlayer: (open: boolean) => void;
  setLyrics: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
}

function shuffled<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
      queue: [],
      originalQueue: [],
      index: 0,
      isPlaying: false,
      position: 0,
      seekTarget: null,
      volume: 0.7,
      shuffle: false,
      repeat: 'off',
      fullPlayerOpen: false,
      lyricsOpen: false,
      queueOpen: false,
      sleepEndAt: null,
      sleepEndOfTrack: false,
      abLoopStart: null,
      abLoopEnd: null,
      remoteControlling: false,

      current: () => get().queue[get().index],

      playTracks: (tracks, startIndex = 0, opts) => {
        if (!tracks.length) return;
        radioFetchSeq++;
        radioFetchInflight = false;
        const clampedStart = Math.max(0, Math.min(Math.floor(startIndex), tracks.length - 1));
        const wantShuffle = opts?.shuffle ?? get().shuffle;
        let queue = tracks;
        let index = clampedStart;
        if (wantShuffle) {
          const firstIdx = opts?.shuffle ? Math.floor(Math.random() * tracks.length) : clampedStart;
          const first = tracks[firstIdx];
          queue = [first, ...shuffled(tracks.filter((_, i) => i !== firstIdx))];
          index = 0;
        }
        set({ queue, originalQueue: tracks, index, position: 0, seekTarget: null, isPlaying: true, shuffle: wantShuffle, abLoopStart: null, abLoopEnd: null });
      },

      startTrackRadio: async (track) => {
        registerTrack(track);
        get().playTracks([track], 0, { shuffle: false });
        const seq = radioFetchSeq;
        try {
          const vid = track.videoId || (await resolveYouTubeVideoId(track.title, track.artistName));
          if (!vid || seq !== radioFetchSeq) return false;
          const res = await fetch(`/api/radio?videoId=${encodeURIComponent(vid)}&limit=15`);
          if (!res.ok || seq !== radioFetchSeq) return false;
          const data = await res.json();
          const stateAfter = get();
          if (seq !== radioFetchSeq || stateAfter.queue[stateAfter.index]?.id !== track.id) {
            return false;
          }
          if (data?.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
            const mapped = data.tracks
              .map(mapRadioTrack)
              .filter((x: Track) => x.id !== track.id && x.videoId !== vid);
            if (mapped.length > 0) {
              const ordered = stateAfter.shuffle ? [track, ...shuffled(mapped)] : [track, ...mapped];
              set({
                queue: ordered,
                originalQueue: [track, ...mapped],
              });
              return true;
            }
          }
          return false;
        } catch {
          return false;
        }
      },

      playNext: (track) => {
        const { queue, index } = get();
        if (!queue.length) {
          return get().playTracks([track]);
        }
        const updated = [...queue];
        updated.splice(index + 1, 0, track);
        set({ queue: updated, originalQueue: [...get().originalQueue, track] });
      },

      addToQueue: (track) => {
        const { queue } = get();
        if (!queue.length) {
          return get().playTracks([track]);
        }
        set({
          queue: [...queue, track],
          originalQueue: [...get().originalQueue, track],
        });
      },

      addTracksToQueue: (tracks) => {
        if (!tracks.length) return;
        const { queue, originalQueue } = get();
        if (!queue.length) {
          return get().playTracks(tracks);
        }
        set({
          queue: [...queue, ...tracks],
          originalQueue: [...originalQueue, ...tracks],
        });
      },

      moveInQueue: (fromIndex, toIndex) => {
        const { queue, index, shuffle } = get();
        if (
          fromIndex === toIndex ||
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= queue.length ||
          toIndex >= queue.length
        ) {
          return;
        }
        const updated = [...queue];
        const [moved] = updated.splice(fromIndex, 1);
        updated.splice(toIndex, 0, moved);
        let nextIndex = index;
        if (index === fromIndex) {
          nextIndex = toIndex;
        } else if (fromIndex < index && toIndex >= index) {
          nextIndex = index - 1;
        } else if (fromIndex > index && toIndex <= index) {
          nextIndex = index + 1;
        }
        set({ queue: updated, index: nextIndex, ...(shuffle ? {} : { originalQueue: updated }) });
      },

      setSleepTimer: (mode) => {
        if (mode === 'track') {
          set({ sleepEndAt: null, sleepEndOfTrack: true });
        } else if (typeof mode === 'number' && Number.isFinite(mode) && mode > 0) {
          set({ sleepEndAt: Date.now() + mode * 60000, sleepEndOfTrack: false });
        } else {
          set({ sleepEndAt: null, sleepEndOfTrack: false });
        }
      },

      setAbPointA: () => {
        const cur = get().current();
        if (!cur) return;
        const a = Math.max(0, Math.round(get().position * 10) / 10);
        const curB = get().abLoopEnd;
        set({
          abLoopStart: a,
          abLoopEnd: curB !== null && curB > a + 0.5 ? curB : null,
        });
      },

      setAbPointB: () => {
        const cur = get().current();
        if (!cur) return;
        const pos = Math.max(0, Math.round(get().position * 10) / 10);
        const start = get().abLoopStart ?? 0;
        if (pos > start + 0.5) {
          set({ abLoopStart: start, abLoopEnd: pos });
          get().seek(start);
        } else if (start > pos + 0.5) {
          set({ abLoopStart: pos, abLoopEnd: start });
          get().seek(pos);
        }
      },

      clearAbLoop: () => set({ abLoopStart: null, abLoopEnd: null }),

      removeFromQueue: (removeIndex) => {
        const { queue, originalQueue, index, shuffle } = get();
        if (removeIndex < 0 || removeIndex >= queue.length) return;

        const targetTrack = queue[removeIndex];
        const newQueue = queue.filter((_, i) => i !== removeIndex);
        let newOrig = newQueue;
        if (shuffle) {
          const origRemoveIdx = targetTrack ? originalQueue.findIndex((t) => t.id === targetTrack.id) : -1;
          newOrig = origRemoveIdx >= 0 ? originalQueue.filter((_, i) => i !== origRemoveIdx) : originalQueue;
        }

        if (!newQueue.length) {
          return set({ queue: [], originalQueue: [], index: 0, isPlaying: false, position: 0, seekTarget: 0, abLoopStart: null, abLoopEnd: null });
        }

        if (removeIndex < index) {
          set({ queue: newQueue, originalQueue: newOrig, index: index - 1 });
        } else if (removeIndex === index) {
          const nextIndex = index < newQueue.length ? index : 0;
          set({ queue: newQueue, originalQueue: newOrig, index: nextIndex, position: 0, seekTarget: 0, abLoopStart: null, abLoopEnd: null });
        } else {
          set({ queue: newQueue, originalQueue: newOrig });
        }
      },

      clearQueue: () => {
        const { queue, index } = get();
        if (!queue.length) return;
        const current = queue[index];
        if (current) {
          set({ queue: [current], originalQueue: [current], index: 0 });
        } else {
          set({ queue: [], originalQueue: [], index: 0, isPlaying: false, position: 0, seekTarget: null, abLoopStart: null, abLoopEnd: null });
        }
      },

      togglePlay: () => {
        if (!get().queue.length) return;
        set({ isPlaying: !get().isPlaying });
      },

      next: (auto = false) => {
        const { index, queue, repeat, sleepEndOfTrack } = get();
        if (!queue.length) return;
        if (auto && sleepEndOfTrack) {
          return set({ isPlaying: false, sleepEndOfTrack: false, sleepEndAt: null });
        }
        if (auto && repeat === 'one') return set({ position: 0, seekTarget: 0, isPlaying: true });
        if (index < queue.length - 1) {
          radioFetchSeq++;
          return set({ index: index + 1, position: 0, seekTarget: null, isPlaying: auto ? true : get().isPlaying, abLoopStart: null, abLoopEnd: null });
        }
        if (repeat === 'all' || !auto) {
          radioFetchSeq++;
          return set({ index: 0, position: 0, seekTarget: null, isPlaying: auto ? true : get().isPlaying, abLoopStart: null, abLoopEnd: null });
        }

        // Autoplay radio continues seamlessly when the queue finishes
        if (auto && useAudioSettings.getState().autoplay) {
          const lastTrack = queue[index];
          if (lastTrack) {
            if (radioFetchInflight) return;
            radioFetchInflight = true;
            const seq = ++radioFetchSeq;
            const snapshotTrackId = lastTrack.id;
            const snapshotIndex = index;
            const snapshotLen = queue.length;

            (async () => {
              try {
                const vid = lastTrack.videoId || (await resolveYouTubeVideoId(lastTrack.title, lastTrack.artistName));
                if (seq !== radioFetchSeq) return;
                if (!vid) {
                  set({ isPlaying: false, position: 0, index: 0, seekTarget: null, abLoopStart: null, abLoopEnd: null });
                  return;
                }
                const r = await fetch(`/api/radio?videoId=${encodeURIComponent(vid)}&limit=12`);
                const data = r.ok ? await r.json() : null;
                const curState = get();
                // Ignore stale response if user switched track or queue in the meantime
                if (
                  seq !== radioFetchSeq ||
                  curState.index !== snapshotIndex ||
                  curState.queue.length !== snapshotLen ||
                  curState.queue[curState.index]?.id !== snapshotTrackId
                ) {
                  return;
                }
                if (data?.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
                  const mapped: Track[] = data.tracks.map(mapRadioTrack);
                  const existingIds = new Set(curState.queue.map((t) => t.id));
                  const fresh = mapped.filter((t) => !existingIds.has(t.id));
                  const toAppend = fresh.length > 0 ? fresh : mapped;
                  set({
                    queue: [...curState.queue, ...toAppend],
                    originalQueue: [...curState.originalQueue, ...toAppend],
                    index: curState.index + 1,
                    position: 0,
                    seekTarget: null,
                    isPlaying: true,
                    abLoopStart: null,
                    abLoopEnd: null,
                  });
                  return;
                }
                set({ isPlaying: false, position: 0, index: 0, seekTarget: null, abLoopStart: null, abLoopEnd: null });
              } catch {
                if (seq === radioFetchSeq) {
                  set({ isPlaying: false, position: 0, index: 0, seekTarget: null, abLoopStart: null, abLoopEnd: null });
                }
              } finally {
                if (seq === radioFetchSeq) radioFetchInflight = false;
              }
            })();
            return;
          }
        }

        set({ isPlaying: false, position: 0, index: 0, seekTarget: null, abLoopStart: null, abLoopEnd: null });
      },

      previous: () => {
        const { index, position, queue, repeat } = get();
        if (!queue.length) return;
        radioFetchSeq++;
        // Match desktop player behavior: restart current track if past 3 seconds
        if (position > 3) return set({ position: 0, seekTarget: 0 });
        if (index === 0) {
          if (repeat === 'all' && queue.length > 1) {
            return set({ index: queue.length - 1, position: 0, seekTarget: null, abLoopStart: null, abLoopEnd: null });
          }
          return set({ position: 0, seekTarget: 0 });
        }
        set({ index: index - 1, position: 0, seekTarget: null, abLoopStart: null, abLoopEnd: null });
      },

      seek: (seconds) => {
        const cur = get().current();
        if (!cur || !Number.isFinite(seconds)) return;
        const maxDur = cur.duration > 0 ? cur.duration : Infinity;
        const clamped = Math.max(0, Math.min(seconds, maxDur));
        set({ position: clamped, seekTarget: clamped });
      },

      setVolume: (v) => {
        if (!Number.isFinite(v)) return;
        set({ volume: Math.max(0, Math.min(1, v)) });
      },

      toggleShuffle: () => {
        const { shuffle, queue, originalQueue, index } = get();
        const cur = queue[index];
        if (!cur) return set({ shuffle: !shuffle });
        if (!shuffle) {
          const rest = shuffled(queue.filter((_, i) => i !== index));
          set({ shuffle: true, queue: [cur, ...rest], index: 0 });
        } else {
          const base = originalQueue.length ? originalQueue : queue;
          const targetIndex = base.findIndex((t) => t.id === cur.id);
          set({ shuffle: false, queue: base, index: targetIndex >= 0 ? targetIndex : 0 });
        }
      },

      cycleRepeat: () => {
        const order: RepeatMode[] = ['off', 'all', 'one'];
        set({ repeat: order[(order.indexOf(get().repeat) + 1) % order.length] });
      },

      jumpTo: (index) => {
        const { queue, index: curIdx } = get();
        if (!queue.length || index < 0 || index >= queue.length) return;
        radioFetchSeq++;
        radioFetchInflight = false;
        set({
          index,
          position: 0,
          seekTarget: index === curIdx ? 0 : null,
          isPlaying: true,
          ...(index !== curIdx ? { abLoopStart: null, abLoopEnd: null } : {}),
        });
      },

      tick: (delta) => {
        const { isPlaying, position, abLoopStart, abLoopEnd } = get();
        const cur = get().current();
        if (!isPlaying || !cur) return;
        const pos = position + delta;
        if (abLoopStart !== null && abLoopEnd !== null && abLoopEnd > abLoopStart + 0.5 && pos >= abLoopEnd) {
          return get().seek(abLoopStart);
        }
        if (pos >= cur.duration) get().next(true);
        else set({ position: pos });
      },

      setFullPlayer: (open) => set({ fullPlayerOpen: open }),
      setLyrics: (open) => set({ lyricsOpen: open }),
      setQueueOpen: (open) => set({ queueOpen: open }),
    }),
    {
      name: 'opentune-player',
      // Persist only playback state that should survive a reload
      partialize: (s) => ({
        queue: s.queue,
        originalQueue: s.originalQueue,
        index: s.index,
        position: s.position,
        volume: s.volume,
        shuffle: s.shuffle,
        repeat: s.repeat,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        for (const tr of state.queue) registerTrack(tr);
        for (const tr of state.originalQueue) registerTrack(tr);
      },
      merge: (persistedState: any, currentState: PlayerState): PlayerState => {
        const p = persistedState && typeof persistedState === 'object' ? persistedState : {};
        const queue: Track[] = Array.isArray(p.queue)
          ? p.queue.filter((t: any) => t && typeof t.id === 'string' && typeof t.title === 'string')
          : currentState.queue;
        const origRaw: Track[] = Array.isArray(p.originalQueue)
          ? p.originalQueue.filter((t: any) => t && typeof t.id === 'string' && typeof t.title === 'string')
          : queue;
        const rawIdx = typeof p.index === 'number' && Number.isFinite(p.index) ? Math.floor(p.index) : 0;
        const index = queue.length > 0 ? Math.max(0, Math.min(rawIdx, queue.length - 1)) : 0;
        const position = typeof p.position === 'number' && Number.isFinite(p.position) && p.position >= 0 ? p.position : 0;
        const volume = typeof p.volume === 'number' && Number.isFinite(p.volume) ? Math.max(0, Math.min(1, p.volume)) : currentState.volume;
        const repeat: RepeatMode = p.repeat === 'all' || p.repeat === 'one' || p.repeat === 'off' ? p.repeat : currentState.repeat;
        return {
          ...currentState,
          queue,
          originalQueue: origRaw,
          index,
          position,
          volume,
          shuffle: Boolean(p.shuffle),
          repeat,
          isPlaying: false,
          seekTarget: null,
        };
      },
    },
  ),
);

/** Convenience selector hook for the current track (updates on track change). */
export const useCurrentTrack = () => usePlayer((s) => s.queue[s.index]);
