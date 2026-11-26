import type { Playlist, Track } from '../types';
import { useHistory } from '../store/history';
import { getT } from '../i18n';
import { buildResilientArtwork, stringToColors } from './musicSearch';
import { registerPlaylist, registerTrack } from '../data/catalog';

const STORAGE_KEY = 'opentune-daily-mixes';

interface CachedMixes {
  date: string;
  playlists: Playlist[];
  tracks: Track[];
  seedArtists?: string[];
}

const DEFAULT_ARTISTS = ['The Weeknd', 'Daft Punk', 'Coldplay'];
let inflightMixesPromise: Promise<Playlist[]> | null = null;

function applyLocalizedMixMetadata(playlists: Playlist[], seedArtists?: string[]): Playlist[] {
  const t = getT();
  return playlists.map((p, idx) => {
    const artist = seedArtists?.[idx];
    const localized: Playlist = {
      ...p,
      title: t.dailyMixTitle(idx + 1),
      curator: t.madeForYou,
      ...(artist
        ? {
            description: t.dailyMixDesc(artist),
            caption: t.dailyMixCaption(artist),
          }
        : {}),
    };
    registerPlaylist(localized);
    return localized;
  });
}

function readCachedMixes(): CachedMixes | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || typeof cached !== 'object' || !Array.isArray(cached.playlists)) return null;
    return cached as CachedMixes;
  } catch {
    return null;
  }
}

function hydrateMixesIntoCatalog(cached: CachedMixes): Playlist[] {
  if (Array.isArray(cached.tracks)) {
    for (const tr of cached.tracks) {
      if (tr && typeof tr.id === 'string' && typeof tr.title === 'string') {
        registerTrack(tr);
      }
    }
  }
  const validPlaylists = cached.playlists.filter(
    (p): p is Playlist => Boolean(p && typeof p.id === 'string' && Array.isArray(p.trackIds))
  );
  return applyLocalizedMixMetadata(validPlaylists, cached.seedArtists);
}

// Hydrate any cached mixes into memory right away so direct navigation to /playlist/daily-mix-* works on reload
const initialCachedMixes = readCachedMixes();
if (initialCachedMixes && initialCachedMixes.playlists.length > 0) {
  hydrateMixesIntoCatalog(initialCachedMixes);
}

export async function getDailyMixes(force = false): Promise<Playlist[]> {
  const today = new Date().toISOString().slice(0, 10);

  // 1. Try loading from today's cache
  if (!force) {
    const cached = readCachedMixes();
    if (cached && cached.date === today && cached.playlists.length > 0) {
      return hydrateMixesIntoCatalog(cached);
    }
    if (inflightMixesPromise) return inflightMixesPromise;
  }

  const task = (async (): Promise<Playlist[]> => {
    const t = getT();
    // 2. Determine seed artists from recent listening history
    const top = useHistory.getState().topArtists(3).map((a) => a.name);
    const seedArtists = [...top];
    for (const def of DEFAULT_ARTISTS) {
      if (seedArtists.length < 3 && !seedArtists.includes(def)) {
        seedArtists.push(def);
      }
    }

    const targets = seedArtists.slice(0, 3);
    const results = await Promise.all(
      targets.map(async (artist, i) => {
        try {
          const res = await fetch(`/api/yt/search?q=${encodeURIComponent(artist)}`);
          if (!res.ok) return null;
          const data = await res.json();
          const rawTracks: any[] = (data.tracks || []).slice(0, 15);
          if (!rawTracks.length) return null;

          const tracks: Track[] = rawTracks.map((yt, idx) => {
            const colors = stringToColors(`${yt.artistName} ${yt.title}`);
            const tr: Track = {
              id: yt.id,
              title: yt.title,
              artistId: `yt-artist-${encodeURIComponent(yt.artistName)}`,
              artistName: yt.artistName,
              albumId: `yt-album-${encodeURIComponent(yt.albumTitle || yt.title)}`,
              albumTitle: yt.albumTitle || yt.title,
              duration: yt.duration || 180,
              artwork: buildResilientArtwork(colors, {
                primaryUrl: yt.artworkUrl,
                videoId: yt.videoId,
                queryHint: `${yt.title} ${yt.artistName}`,
                pattern: 'mesh',
              }),
              explicit: false,
              trackNumber: idx + 1,
              videoId: yt.videoId,
            };
            registerTrack(tr);
            return tr;
          });

          const colors = stringToColors(`Daily Mix ${i + 1} ${artist}`);
          const pl: Playlist = {
            id: `daily-mix-${i + 1}`,
            title: t.dailyMixTitle(i + 1),
            curator: t.madeForYou,
            description: t.dailyMixDesc(artist),
            caption: t.dailyMixCaption(artist),
            artwork: {
              image: tracks[0]?.artwork.image,
              colors,
              pattern: 'mesh',
              text: `M${i + 1}`,
            },
            trackIds: tracks.map((x) => x.id),
          };
          registerPlaylist(pl);
          return { pl, tracks, artist };
        } catch {
          return null;
        }
      })
    );

    const generatedPlaylists: Playlist[] = [];
    const allTracks: Track[] = [];
    const usedArtists: string[] = [];
    for (const r of results) {
      if (!r) continue;
      generatedPlaylists.push(r.pl);
      allTracks.push(...r.tracks);
      usedArtists.push(r.artist);
    }

    // 4. Save to cache
    if (typeof window !== 'undefined' && generatedPlaylists.length > 0) {
      try {
        const cacheData: CachedMixes = {
          date: today,
          playlists: generatedPlaylists,
          tracks: allTracks,
          seedArtists: usedArtists,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cacheData));
      } catch (_) {}
    }

    return generatedPlaylists;
  })();

  if (!force) inflightMixesPromise = task;
  try {
    return await task;
  } finally {
    if (inflightMixesPromise === task) inflightMixesPromise = null;
  }
}
