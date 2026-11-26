import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Track } from '../types';
import { usePlayer } from './player';

export interface PlayHistoryItem {
  trackId: string;
  track: Track;
  playedAt: number;
}

interface HistoryStore {
  plays: PlayHistoryItem[];
  recordPlay: (track: Track) => void;
  clearHistory: () => void;
  recentTracks: (limit?: number) => Track[];
  topArtists: (limit?: number) => { name: string; count: number }[];
}

export const useHistory = create<HistoryStore>()(
  persist(
    (set, get) => ({
      plays: [],

      recordPlay: (track: Track) => {
        // Strip lyrics to keep localStorage lightweight
        const { lyrics, ...cleanedTrack } = track;
        const item: PlayHistoryItem = {
          trackId: track.id,
          track: cleanedTrack as Track,
          playedAt: Date.now(),
        };

        const current = get().plays;
        // Avoid consecutive duplicate entries within the last 60 seconds
        if (current.length > 0 && current[0].trackId === track.id && Date.now() - current[0].playedAt < 60000) {
          return;
        }

        const updated = [item, ...current.filter((p) => p.trackId !== track.id)].slice(0, 300);
        set({ plays: updated });
      },

      clearHistory: () => set({ plays: [] }),

      recentTracks: (limit = 15) => {
        return get()
          .plays.filter((p) => Boolean(p?.track?.id))
          .slice(0, limit)
          .map((p) => p.track);
      },

      topArtists: (limit = 5) => {
        const counts: Record<string, number> = {};
        for (const p of get().plays) {
          const name = p?.track?.artistName;
          if (name) {
            counts[name] = (counts[name] || 0) + 1;
          }
        }
        return Object.entries(counts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, limit);
      },
    }),
    { name: 'opentune-history' }
  )
);

// Automatic listener to record played tracks (after at least 25s active playback or 40% of duration)
let trackingTrackId: string | null = null;
let accumulatedMs = 0;
let lastActiveAt = 0;
let recordedCurrent = false;

if (typeof window !== 'undefined') {
  usePlayer.subscribe((state) => {
    const now = Date.now();
    if (state.remoteControlling) {
      lastActiveAt = 0;
      return;
    }

    const cur = state.queue[state.index];
    if (!cur) {
      trackingTrackId = null;
      accumulatedMs = 0;
      lastActiveAt = 0;
      recordedCurrent = false;
      return;
    }

    if (cur.id !== trackingTrackId) {
      trackingTrackId = cur.id;
      accumulatedMs = 0;
      lastActiveAt = state.isPlaying ? now : 0;
      recordedCurrent = false;
      return;
    }

    if (state.isPlaying) {
      if (lastActiveAt > 0) {
        accumulatedMs += Math.min(now - lastActiveAt, 5000);
      }
      lastActiveAt = now;
      if (!recordedCurrent) {
        const listenedSec = accumulatedMs / 1000;
        const isQualified = listenedSec >= 25 || (cur.duration > 0 && state.position >= cur.duration * 0.4);
        if (isQualified) {
          recordedCurrent = true;
          useHistory.getState().recordPlay(cur);
        }
      }
    } else {
      lastActiveAt = 0;
    }
  });
}
