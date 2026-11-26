import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Center frequencies (Hz) for the 10-band equalizer. */
export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_PRESETS: Record<string, { label: string; gains: number[] }> = {
  flat: { label: 'Off (Flat)', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { label: 'Bass Booster', gains: [6, 5, 4, 2, 0.5, 0, 0, 0, 0, 0] },
  bassReduce: { label: 'Bass Reducer', gains: [-6, -5, -4, -2, -0.5, 0, 0, 0, 0, 0] },
  pop: { label: 'Pop', gains: [-1, -0.5, 0, 1.5, 3, 3, 1.5, 0, -0.5, -1] },
  rock: { label: 'Rock', gains: [4.5, 3.5, 2, 0.5, -1, -0.5, 1, 2.5, 3.5, 4] },
  hiphop: { label: 'Hip-Hop', gains: [5, 4, 1.5, 3, -1, -1, 1, -0.5, 1.5, 3] },
  electronic: { label: 'Electronic', gains: [4.5, 4, 1.5, 0, -2, 2, 1, 1.5, 4, 5] },
  acoustic: { label: 'Acoustic', gains: [4.5, 4.5, 3.5, 1, 2, 1.5, 3, 3.5, 3, 2] },
  vocal: { label: 'Vocal Boost', gains: [-2, -3, -3, 1.5, 4, 4, 3, 1.5, 0, -1.5] },
  treble: { label: 'Treble Boost', gains: [0, 0, 0, 0, 0, 0.5, 2, 4, 5.5, 6.5] },
  loudness: { label: 'Loudness', gains: [6, 4, 0, 0, -2, 0, -1, -5, 5, 1] },
  night: { label: 'Late Night', gains: [-3, -2, -1, 0, 1, 1.5, 1, 0, -1.5, -3] },
};

export interface AudioSettingsState {
  eqEnabled: boolean;
  eqPreset: string; // key of EQ_PRESETS or 'custom'
  eqGains: number[]; // dB, 10 values in [-12, 12]
  /** Crossfade duration in seconds between tracks (0 = off). */
  crossfade: number;
  /** Preload the next track to eliminate gaps between songs. */
  gapless: boolean;
  /** Level perceived loudness across different tracks. */
  normalize: boolean;
  /** Karaoke mode: attenuate center-channel vocals. */
  vocalRemover: boolean;
  /** Vocal attenuation strength 0..1. */
  vocalAmount: number;
  /** Continue playing similar tracks when queue ends. */
  autoplay: boolean;
  /** Playback speed 0.5..2.0 (default 1.0). */
  playbackRate: number;
  /** Show live audio spectrum visualizer in the expanded player. */
  visualizer: boolean;

  setEqEnabled: (v: boolean) => void;
  setPreset: (key: string) => void;
  setBand: (index: number, db: number) => void;
  setCrossfade: (s: number) => void;
  setGapless: (v: boolean) => void;
  setNormalize: (v: boolean) => void;
  setVocalRemover: (v: boolean) => void;
  toggleVocalRemover: () => void;
  setVocalAmount: (v: number) => void;
  setAutoplay: (v: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setVisualizer: (v: boolean) => void;
  reset: () => void;
}

const DEFAULTS = {
  eqEnabled: false,
  eqPreset: 'flat',
  eqGains: [...EQ_PRESETS.flat.gains],
  crossfade: 0,
  gapless: true,
  normalize: true,
  vocalRemover: false,
  vocalAmount: 0.85,
  autoplay: true,
  playbackRate: 1,
  visualizer: true,
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const useAudioSettings = create<AudioSettingsState>()(
  persist(
    (set, get) => ({
      ...DEFAULTS,
      setEqEnabled: (eqEnabled) => set({ eqEnabled }),
      setPreset: (key) => {
        const p = EQ_PRESETS[key];
        if (!p) return;
        set({ eqPreset: key, eqGains: [...p.gains], eqEnabled: key !== 'flat' ? true : get().eqEnabled });
      },
      setBand: (index, db) => {
        if (index < 0 || index >= EQ_BANDS.length) return;
        const g = [...get().eqGains];
        g[index] = clamp(Math.round(db * 2) / 2, -12, 12);
        set({ eqGains: g, eqPreset: 'custom', eqEnabled: true });
      },
      setCrossfade: (s) => set({ crossfade: clamp(Math.round(s), 0, 12) }),
      setGapless: (gapless) => set({ gapless }),
      setNormalize: (normalize) => set({ normalize }),
      setVocalRemover: (vocalRemover) => set({ vocalRemover }),
      toggleVocalRemover: () => set({ vocalRemover: !get().vocalRemover }),
      setVocalAmount: (v) => set({ vocalAmount: clamp(v, 0, 1) }),
      setAutoplay: (autoplay) => set({ autoplay }),
      setPlaybackRate: (rate) => {
        const clamped = clamp(Math.round(rate * 20) / 20, 0.5, 2);
        set({ playbackRate: clamped });
      },
      setVisualizer: (visualizer) => set({ visualizer }),
      reset: () => set({ ...DEFAULTS, eqGains: [...DEFAULTS.eqGains] }),
    }),
    {
      name: 'opentune-audio-settings',
      merge: (persisted: any, current: AudioSettingsState) => {
        if (!persisted || typeof persisted !== 'object') return current;
        const rawGains = Array.isArray(persisted.eqGains) && persisted.eqGains.length === EQ_BANDS.length
          ? persisted.eqGains.map((v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, -12, 12) : 0))
          : current.eqGains;
        return {
          ...current,
          ...persisted,
          eqGains: rawGains,
          crossfade: typeof persisted.crossfade === 'number' && Number.isFinite(persisted.crossfade) ? clamp(Math.round(persisted.crossfade), 0, 12) : current.crossfade,
          vocalAmount: typeof persisted.vocalAmount === 'number' && Number.isFinite(persisted.vocalAmount) ? clamp(persisted.vocalAmount, 0, 1) : current.vocalAmount,
          playbackRate: typeof persisted.playbackRate === 'number' && Number.isFinite(persisted.playbackRate) ? clamp(Math.round(persisted.playbackRate * 20) / 20, 0.5, 2) : 1,
          visualizer: typeof persisted.visualizer === 'boolean' ? persisted.visualizer : current.visualizer,
        };
      },
    },
  ),
);
