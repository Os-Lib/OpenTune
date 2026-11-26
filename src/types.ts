/**
 * App data model.
 * Stream provider responses map directly onto these types so the UI stays decoupled.
 */

export type ArtPattern =
  | 'mesh'
  | 'sunburst'
  | 'circle'
  | 'stripes'
  | 'diagonal'
  | 'waves'
  | 'split'
  | 'rings';

/** Artwork: real cover image (`image`) or generated artwork (colors + pattern). */
export interface Artwork {
  image?: string;
  /** Secondary fallback URLs tried sequentially if `image` fails. */
  fallbackImages?: string[];
  colors: [string, string, string];
  pattern: ArtPattern;
  /** Large label text overlaid on generated artwork (e.g., "New Music Mix"). */
  text?: string;
  textColor?: string;
  /** Show the corner app badge (editorial playlists). */
  badge?: boolean;
}

export interface LyricLine {
  /** Seconds from the start of the track. */
  time: number;
  text: string;
}

export interface Track {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  albumId: string;
  albumTitle: string;
  duration: number; // seconds
  artwork: Artwork;
  explicit?: boolean;
  trackNumber?: number;
  lyrics?: LyricLine[];
  /** Audio stream URL populated dynamically by the streaming backend. */
  streamUrl?: string;
  /** YouTube video ID for full-length stream resolution and playback. */
  videoId?: string;
}

export interface Album {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  year: number;
  genre: string;
  artwork: Artwork;
  description?: string;
  trackIds: string[];
  isSingle?: boolean;
}

export interface Artist {
  id: string;
  name: string;
  artwork: Artwork;
  genre: string;
  bio?: string;
}

export interface Playlist {
  id: string;
  title: string;
  curator: string;
  description?: string;
  /** Bottom strip caption displayed on large featured cards. */
  caption?: string;
  artwork: Artwork;
  trackIds: string[];
  isUserPlaylist?: boolean;
  isStation?: boolean;
}

/** Generic item reference rendered inside horizontal shelf rows. */
export type MediaRef =
  | { kind: 'album'; id: string }
  | { kind: 'playlist'; id: string }
  | { kind: 'artist'; id: string };
