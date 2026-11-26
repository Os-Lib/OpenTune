/**
 * Application data access layer combining the built-in catalog with dynamic tracks.
 */
import { albums, artists, playlists, tracks } from './mock';
import type { Album, Artist, Artwork, MediaRef, Playlist, Track } from '../types';

let getExternalPlaylist: ((id: string) => Playlist | undefined) | null = null;
export function setExternalPlaylistGetter(getter: (id: string) => Playlist | undefined) {
  getExternalPlaylist = getter;
}

export const getTrack = (id: string): Track | undefined => tracks[id];
export const getAlbum = (id: string): Album | undefined => albums[id];
export const getArtist = (id: string): Artist | undefined => artists[id];
export const getPlaylist = (id: string): Playlist | undefined => playlists[id] || getExternalPlaylist?.(id);

if (typeof window !== 'undefined') {
  try {
    const cached = localStorage.getItem('opentune-cached-tracks');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.assign(tracks, parsed);
      }
    }
  } catch (_) {}
}

export function registerTrack(t: Track) {
  if (!t || typeof t.id !== 'string' || !t.id) return;
  tracks[t.id] = t;
  if (typeof window !== 'undefined') {
    try {
      const raw = JSON.parse(localStorage.getItem('opentune-cached-tracks') || '{}');
      const cached = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      const { lyrics, ...meta } = t;
      cached[t.id] = meta;
      const keys = Object.keys(cached);
      if (keys.length > 1000) {
        delete cached[keys[0]];
      }
      localStorage.setItem('opentune-cached-tracks', JSON.stringify(cached));
    } catch (_) {}
  }
}

export function registerAlbum(a: Album) {
  albums[a.id] = a;
}

export function registerArtist(ar: Artist) {
  artists[ar.id] = ar;
}

export function registerPlaylist(p: Playlist) {
  if (!p || typeof p.id !== 'string' || !p.id) return;
  playlists[p.id] = p;
}

export function unregisterPlaylist(id: string) {
  delete playlists[id];
}

const byIds = (ids: string[]) => ids.map((id) => tracks[id]).filter(Boolean) as Track[];

export const albumTracks = (a: Album) => byIds(a.trackIds);
export const playlistTracks = (p: Playlist) => byIds(p.trackIds);

export const allAlbums = () => Object.values(albums);
export const allArtists = () => Object.values(artists).sort((a, b) => a.name.localeCompare(b.name));
export const allTracks = () => Object.values(tracks);
export const userPlaylists = () => Object.values(playlists).filter((p) => p.isUserPlaylist);

export const artistAlbums = (artistId: string) =>
  allAlbums().filter((a) => a.artistId === artistId).sort((a, b) => b.year - a.year);
export const artistTopTracks = (artistId: string) =>
  allTracks().filter((t) => t.artistId === artistId).slice(0, 8);

/** Ready-to-render card metadata for any catalog reference. */
export interface ResolvedRef {
  title: string;
  subtitle: string;
  artwork: Artwork;
  href: string;
  caption?: string;
  round?: boolean;
  tracks: Track[];
}

export function resolveRef(ref: MediaRef): ResolvedRef | undefined {
  if (ref.kind === 'album') {
    const a = albums[ref.id];
    if (!a) return;
    return { title: a.title, subtitle: a.artistName, artwork: a.artwork, href: `/album/${a.id}`, tracks: albumTracks(a) };
  }
  if (ref.kind === 'playlist') {
    const p = getPlaylist(ref.id);
    if (!p) return;
    return {
      title: p.title,
      subtitle: p.curator,
      artwork: p.artwork,
      href: `/playlist/${p.id}`,
      caption: p.caption,
      tracks: playlistTracks(p),
    };
  }
  const ar = artists[ref.id];
  if (!ar) return;
  return {
    title: ar.name,
    subtitle: ar.genre,
    artwork: ar.artwork,
    href: `/artist/${ar.id}`,
    round: true,
    tracks: artistTopTracks(ar.id),
  };
}

/** Tolerant diacritic-insensitive search across local catalog items. */
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function search(query: string) {
  const q = norm(query.trim());
  if (!q) return { tracks: [], albums: [], artists: [], playlists: [] };
  const lyricsMatch = (tr: Track) => tr.lyrics?.some((l) => norm(l.text).includes(q));
  return {
    artists: allArtists().filter((a) => norm(a.name).includes(q)),
    albums: allAlbums().filter((a) => norm(a.title).includes(q) || norm(a.artistName).includes(q)),
    tracks: allTracks().filter(
      (tr) => norm(tr.title).includes(q) || norm(tr.artistName).includes(q) || lyricsMatch(tr),
    ),
    playlists: Object.values(playlists).filter((p) => norm(p.title).includes(q)),
  };
}

/* ------------------------------------------------------------------ */
/* Default showcase editorial sections                                */
/* ------------------------------------------------------------------ */

export interface Pick {
  eyebrow: string;
  ref: MediaRef;
}

export const homeTopPicks: Pick[] = [
  { eyebrow: 'Made for You', ref: { kind: 'playlist', id: 'new-music-mix' } },
  { eyebrow: 'With Marta Sole', ref: { kind: 'playlist', id: 'songwriters' } },
  { eyebrow: 'With Elio Ferri', ref: { kind: 'playlist', id: 'elio-station' } },
  { eyebrow: 'Made for You', ref: { kind: 'playlist', id: 'discovery' } },
  { eyebrow: 'Just Updated', ref: { kind: 'playlist', id: 'rnb-now' } },
  { eyebrow: 'Made for You', ref: { kind: 'playlist', id: 'favorites-mix' } },
];

export const homeRecentlyPlayed: MediaRef[] = [
  { kind: 'album', id: 'sirio' },
  { kind: 'album', id: 'x2vr' },
  { kind: 'album', id: 'after-hours' },
  { kind: 'album', id: 'hit-me-hard-and-soft' },
  { kind: 'album', id: 'luci-rosse' },
  { kind: 'playlist', id: 'chill-mix' },
  { kind: 'album', id: 'long-roads' },
  { kind: 'album', id: 'golden-hour' },
];

export const homeMadeForYou: MediaRef[] = [
  { kind: 'playlist', id: 'new-music-mix' },
  { kind: 'playlist', id: 'favorites-mix' },
  { kind: 'playlist', id: 'chill-mix' },
  { kind: 'playlist', id: 'discovery' },
];

export const homeEveryone: MediaRef[] = [
  { kind: 'album', id: 'il-coraggio-dei-bambini' },
  { kind: 'album', id: 'noi-loro-gli-altri' },
  { kind: 'album', id: 'la-divina-commedia' },
  { kind: 'album', id: 'vortice' },
  { kind: 'album', id: 'music-of-the-spheres' },
  { kind: 'album', id: 'radical-optimism' },
  { kind: 'album', id: 'cemento' },
  { kind: 'album', id: 'glass-houses' },
];

export const newHero: Pick[] = [
  { eyebrow: 'FEATURED ALBUM', ref: { kind: 'album', id: 'sirio' } },
  { eyebrow: 'TOP PLAYLIST', ref: { kind: 'playlist', id: 'todays-hits' } },
  { eyebrow: 'NEW ALBUM', ref: { kind: 'album', id: 'hit-me-hard-and-soft' } },
  { eyebrow: 'TRENDING ALBUM', ref: { kind: 'album', id: 'il-coraggio-dei-bambini' } },
];

export const newReleases: MediaRef[] = [
  { kind: 'album', id: 'hit-me-hard-and-soft' },
  { kind: 'album', id: 'radical-optimism' },
  { kind: 'album', id: 'x2vr' },
  { kind: 'album', id: 'vortice' },
  { kind: 'album', id: 'sirio' },
  { kind: 'album', id: 'la-divina-commedia' },
  { kind: 'album', id: 'luci-rosse' },
  { kind: 'album', id: 'cemento' },
];

export const editorialPlaylists: MediaRef[] = [
  { kind: 'playlist', id: 'todays-hits' },
  { kind: 'playlist', id: 'rnb-now' },
  { kind: 'playlist', id: 'songwriters' },
  { kind: 'playlist', id: 'focus' },
  { kind: 'playlist', id: 'chill-mix' },
];

export const radioHero: Pick[] = [
  { eyebrow: 'LIVE ON AIR', ref: { kind: 'playlist', id: 'radio-1' } },
  { eyebrow: 'LIVE ON AIR', ref: { kind: 'playlist', id: 'radio-hits' } },
  { eyebrow: 'LIVE ON AIR', ref: { kind: 'playlist', id: 'radio-country' } },
];

export const radioStations: MediaRef[] = [
  { kind: 'playlist', id: 'discovery' },
  { kind: 'playlist', id: 'elio-station' },
  { kind: 'playlist', id: 'chill-mix' },
  { kind: 'playlist', id: 'favorites-mix' },
];
