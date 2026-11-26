import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getTrack, registerTrack } from '../data/catalog';
import type { Track } from '../types';

export type ThemeMode = 'auto' | 'light' | 'dark';
export type LocaleCode = 'it' | 'en' | 'fr' | 'es' | 'de' | 'pt' | 'nl' | 'pl' | 'tr' | 'ru' | 'ja' | 'ko' | 'zh';
export type LocaleSetting = 'auto' | LocaleCode;

const VALID_THEMES = new Set<ThemeMode>(['auto', 'light', 'dark']);
const VALID_LOCALES = new Set<LocaleSetting>([
  'auto', 'it', 'en', 'fr', 'es', 'de', 'pt', 'nl', 'pl', 'tr', 'ru', 'ja', 'ko', 'zh',
]);

interface SettingsState {
  theme: ThemeMode;
  language: LocaleSetting;
  favorites: string[]; // favorite track IDs
  favoritesUpdatedAt: number;
  setTheme: (t: ThemeMode) => void;
  setLanguage: (lang: LocaleSetting) => void;
  toggleFavorite: (trackId: string) => void;
  addFavorites: (trackIds: string[]) => number;
  clearFavorites: () => void;
}

const DEMO_MOCK_IDS = new Set(['luci-rosse-t1', 'glass-houses-t1', 'sale-t1', 'long-roads-t2']);

function syncFavoritesToServer(favorites: string[], favoritesUpdatedAt: number) {
  if (typeof window === 'undefined') return;
  const tracks: Omit<Track, 'lyrics'>[] = [];
  const seen = new Set<string>();
  for (const id of favorites) {
    if (seen.has(id)) continue;
    seen.add(id);
    const tr = getTrack(id);
    if (tr) {
      const { lyrics, ...meta } = tr;
      tracks.push(meta);
    }
  }
  fetch('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ favorites, favoritesUpdatedAt, tracks }),
  }).catch(() => {});
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      theme: 'auto',
      language: 'auto',
      favorites: [],
      favoritesUpdatedAt: 0,
      setTheme: (theme) => set({ theme: VALID_THEMES.has(theme) ? theme : 'auto' }),
      setLanguage: (language) => set({ language: VALID_LOCALES.has(language) ? language : 'auto' }),
      toggleFavorite: (id: string) => {
        const favs: string[] = get().favorites;
        const next = favs.includes(id) ? favs.filter((f: string) => f !== id) : [id, ...favs];
        const ts = Date.now();
        set({ favorites: next, favoritesUpdatedAt: ts });
        syncFavoritesToServer(next, ts);
      },
      addFavorites: (ids: string[]) => {
        const cur = get().favorites;
        const seen = new Set(cur);
        const merged = [...cur];
        let added = 0;
        for (const id of ids) {
          if (typeof id === 'string' && id && !DEMO_MOCK_IDS.has(id) && !seen.has(id)) {
            seen.add(id);
            merged.push(id);
            added++;
          }
        }
        if (added > 0) {
          const ts = Date.now();
          set({ favorites: merged, favoritesUpdatedAt: ts });
          syncFavoritesToServer(merged, ts);
        }
        return added;
      },
      clearFavorites: () => {
        const ts = Date.now();
        set({ favorites: [], favoritesUpdatedAt: ts });
        syncFavoritesToServer([], ts);
      },
    }),
    {
      name: 'opentune-settings',
      merge: (persistedState: any, currentState: SettingsState) => {
        const raw = Array.isArray(persistedState?.favorites) ? persistedState.favorites : [];
        const cleaned = raw.filter((id: unknown): id is string => typeof id === 'string' && !DEMO_MOCK_IDS.has(id));
        const theme = VALID_THEMES.has(persistedState?.theme) ? persistedState.theme : currentState.theme;
        const language = VALID_LOCALES.has(persistedState?.language) ? persistedState.language : currentState.language;
        const favoritesUpdatedAt = typeof persistedState?.favoritesUpdatedAt === 'number' && Number.isFinite(persistedState.favoritesUpdatedAt)
          ? persistedState.favoritesUpdatedAt
          : 0;
        return {
          ...currentState,
          theme,
          language,
          favorites: cleaned,
          favoritesUpdatedAt,
        };
      },
    },
  ),
);

if (typeof window !== 'undefined') {
  fetch('/api/sync')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data) return;
      if (Array.isArray(data.tracks)) {
        for (const tr of data.tracks) {
          if (tr && typeof tr.id === 'string') registerTrack(tr);
        }
      }
      if (!Array.isArray(data.favorites)) return;
      const serverFavs = data.favorites.filter(
        (id: unknown): id is string => typeof id === 'string' && !DEMO_MOCK_IDS.has(id),
      );
      const state = useSettings.getState();
      const serverTs = typeof data.favoritesUpdatedAt === 'number' ? data.favoritesUpdatedAt : 0;
      if (serverTs > state.favoritesUpdatedAt) {
        useSettings.setState({ favorites: serverFavs, favoritesUpdatedAt: serverTs });
      } else if (state.favorites.length > 0 && serverFavs.length === 0) {
        syncFavoritesToServer(state.favorites, state.favoritesUpdatedAt || Date.now());
      } else if (serverFavs.length > 0 && state.favorites.length === 0 && serverTs === 0) {
        useSettings.setState({ favorites: serverFavs, favoritesUpdatedAt: Date.now() });
      }
    })
    .catch(() => {});
}

export const useIsFavorite = (id?: string) => useSettings((s) => !!id && s.favorites.includes(id));
