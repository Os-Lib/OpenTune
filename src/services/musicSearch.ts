import type { Album, Artist, Artwork, Track } from '../types';
import { getAlbum as getCatalogAlbum, getArtist as getCatalogArtist } from '../data/catalog';
import { resolveLocale } from '../i18n';
import { useSettings } from '../store/settings';

const COUNTRY_BY_LOCALE: Record<ReturnType<typeof resolveLocale>, string> = {
  it: 'IT',
  en: 'US',
  fr: 'FR',
  es: 'ES',
  de: 'DE',
  pt: 'BR',
  nl: 'NL',
  pl: 'PL',
  tr: 'TR',
  ru: 'RU',
  ja: 'JP',
  ko: 'KR',
  zh: 'CN',
};

function getStorefrontCountry(): string {
  const lang = useSettings.getState().language;
  return COUNTRY_BY_LOCALE[resolveLocale(lang)] || 'US';
}

function isPlaceholderArtist(name?: string): boolean {
  const n = (name || '').trim().toLowerCase();
  return !n || n === 'artist' || n === 'artista' || n === 'unknown artist' || n === 'artista sconosciuto';
}

function safeDecode(str: string): string {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

/**
 * Generate 3 harmonic accent colors from a string (used for the full-screen blurred background).
 */
export function stringToColors(str: string): [string, string, string] {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h1 = Math.abs(hash) % 360;
  const h2 = (h1 + 45) % 360;
  const h3 = (h1 + 140) % 360;

  return [
    `hsl(${h1}, 75%, 45%)`,
    `hsl(${h2}, 85%, 35%)`,
    `hsl(${h3}, 90%, 20%)`
  ];
}

/** Convert iTunes artwork URLs to Retina 600x600 quality */
export function getHdArtworkUrl(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/\/\d+x\d+bb\.jpg/i, '/600x600bb.jpg');
}

const GOOGLE_IMG_RE = /^https:\/\/(?:[a-z0-9-]+\.)?(?:googleusercontent|ggpht)\.com\//i;
const VARIANT_TAG_RE = /\b(?:remix|live|acoustic|acustica|instrumental|strumentale|sped\s*up|slowed)\b/i;

function stripDiacritics(str: string): string {
  return (str || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function normBaseTitle(title: string): string {
  return stripDiacritics(title)
    .replace(/\s*[\(\[](?:feat\.?|ft\.?|con|with|prod\.?|official|video|audio|lyric\w*|remaster\w*|deluxe|bonus).*?[\)\]]/gi, '')
    .replace(/\s*-\s*(?:single|ep|remaster\w*).*$/gi, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normStudioTitle(title: string): string {
  return stripDiacritics(title)
    .replace(/\s*[\(\[].*?[\)\]]/g, '')
    .replace(/\s*-\s*(?:single|ep|remaster\w*|remix|live).*$/gi, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normPrimaryArtist(artist: string): string {
  const first = (artist || '').split(/[,&/]|(?:\s+(?:feat\.?|ft\.?|con|with|e|and|x)\s+)/i)[0] || artist;
  return stripDiacritics(first).replace(/[^a-z0-9]/g, '');
}

export function buildResilientArtwork(
  colors: [string, string, string],
  opts: {
    primaryUrl?: string;
    videoId?: string;
    queryHint?: string;
    extraFallbacks?: (string | undefined)[];
    pattern?: Artwork['pattern'];
    text?: string;
  },
): Artwork {
  const candidates: string[] = [];
  const add = (u?: string) => {
    if (!u || typeof u !== 'string') return;
    const t = u.trim();
    if (t && !candidates.includes(t)) candidates.push(t);
  };

  const makeThumbProxy = (rawUrl?: string) => {
    const params = new URLSearchParams();
    if (rawUrl) params.set('u', rawUrl);
    if (opts.videoId) params.set('v', opts.videoId);
    if (opts.queryHint) params.set('q', opts.queryHint);
    const qs = params.toString();
    return qs ? `/api/thumb?${qs}` : undefined;
  };

  if (opts.primaryUrl) {
    if (GOOGLE_IMG_RE.test(opts.primaryUrl)) {
      add(makeThumbProxy(opts.primaryUrl));
      if (opts.videoId) add(`https://i.ytimg.com/vi/${opts.videoId}/hqdefault.jpg`);
      add(opts.primaryUrl);
    } else {
      add(opts.primaryUrl);
    }
  } else if (opts.videoId || opts.queryHint) {
    add(makeThumbProxy(undefined));
    if (opts.videoId) add(`https://i.ytimg.com/vi/${opts.videoId}/hqdefault.jpg`);
  }

  if (opts.extraFallbacks) {
    for (const fb of opts.extraFallbacks) {
      if (fb && GOOGLE_IMG_RE.test(fb)) {
        add(makeThumbProxy(fb));
      }
      add(fb);
    }
  }
  if (opts.videoId) {
    add(`https://i.ytimg.com/vi/${opts.videoId}/hqdefault.jpg`);
  }

  return {
    image: candidates[0],
    ...(candidates.length > 1 ? { fallbackImages: candidates.slice(1) } : {}),
    colors,
    pattern: opts.pattern || 'mesh',
    ...(opts.text ? { text: opts.text } : {}),
  };
}

function mapItunesTrack(item: any): Track {
  const hdImage = getHdArtworkUrl(item.artworkUrl100);
  const colors = stringToColors(`${item.artistName} ${item.trackName}`);

  const artwork: Artwork = {
    image: hdImage,
    colors: colors,
    pattern: 'mesh'
  };

  return {
    id: `itunes-${item.trackId}`,
    title: item.trackName || 'Unknown Track',
    artistId: `itunes-artist-${item.artistId}`,
    artistName: item.artistName || 'Unknown Artist',
    albumId: `itunes-album-${item.collectionId}`,
    albumTitle: item.collectionName || 'Unknown Album',
    duration: Math.round((item.trackTimeMillis || 180000) / 1000),
    artwork: artwork,
    explicit: item.trackExplicitness === 'explicit',
    trackNumber: item.trackNumber || 1,
    streamUrl: item.previewUrl
  };
}

function mapItunesAlbum(item: any, trackIds: string[] = []): Album {
  const hdImage = getHdArtworkUrl(item.artworkUrl100);
  const colors = stringToColors(`${item.artistName} ${item.collectionName}`);
  const parsedYear = item.releaseDate ? new Date(item.releaseDate).getFullYear() : NaN;
  const year = Number.isFinite(parsedYear) ? parsedYear : 2024;

  return {
    id: `itunes-album-${item.collectionId}`,
    title: item.collectionName || 'Unknown Album',
    artistId: `itunes-artist-${item.artistId}`,
    artistName: item.artistName || 'Unknown Artist',
    year,
    genre: item.primaryGenreName || 'Pop',
    artwork: {
      image: hdImage,
      colors: colors,
      pattern: 'mesh'
    },
    trackIds: trackIds,
    isSingle: (item.trackCount || 0) <= 2
  };
}

function mapItunesArtist(item: any): Artist {
  const colors = stringToColors(item.artistName);
  return {
    id: `itunes-artist-${item.artistId}`,
    name: item.artistName,
    genre: item.primaryGenreName || 'Music',
    artwork: {
      colors: colors,
      pattern: 'circle',
      text: item.artistName.slice(0, 2).toUpperCase()
    }
  };
}

export interface LiveSearchResults {
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
}

/**
 * Search tracks, albums, and artists live by combining YouTube Music (full tracks & singles)
 * and the localized iTunes Store catalog (rich metadata & artwork).
 */
export async function searchLiveMusic(query: string): Promise<LiveSearchResults> {
  const q = query.trim();
  if (!q) return { tracks: [], albums: [], artists: [] };

  try {
    const country = getStorefrontCountry();
    const [ytRes, songRes, albumRes] = await Promise.all([
      fetch(`/api/yt/search?q=${encodeURIComponent(q)}`).catch(() => null),
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=${country}&entity=song&limit=25`),
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=${country}&entity=album&limit=10`)
    ]);

    const [ytData, songData, albumData] = await Promise.all([
      ytRes && ytRes.ok ? ytRes.json() : null,
      songRes.ok ? songRes.json() : { results: [] },
      albumRes.ok ? albumRes.json() : { results: [] }
    ]);

    const itunesTracks: Track[] = (songData.results || []).map(mapItunesTrack);
    const itunesAlbums: Album[] = (albumData.results || []).map((a: any) => mapItunesAlbum(a));

    const ytTracks: Track[] = (ytData?.tracks || []).map((yt: any) => {
      const colors = stringToColors(`${yt.artistName} ${yt.title}`);
      const ytBaseTitle = normBaseTitle(yt.title);
      const ytStudioTitle = normStudioTitle(yt.title);
      const ytArtist = normPrimaryArtist(yt.artistName);
      const ytIsVariant = VARIANT_TAG_RE.test(yt.title);

      const exactItunesMatch = itunesTracks.find((it) => {
        const itBaseTitle = normBaseTitle(it.title);
        const itArtist = normPrimaryArtist(it.artistName);
        const artistOk = !ytArtist || !itArtist || ytArtist === itArtist || ytArtist.includes(itArtist) || itArtist.includes(ytArtist);
        return artistOk && itBaseTitle === ytBaseTitle && VARIANT_TAG_RE.test(it.title) === ytIsVariant;
      });

      const fallbackStudioMatch = !exactItunesMatch
        ? itunesTracks.find((it) => {
            const itStudioTitle = normStudioTitle(it.title);
            const itArtist = normPrimaryArtist(it.artistName);
            const artistOk = !ytArtist || !itArtist || ytArtist === itArtist || ytArtist.includes(itArtist) || itArtist.includes(ytArtist);
            return artistOk && Boolean(ytStudioTitle) && itStudioTitle === ytStudioTitle;
          })
        : undefined;

      const primaryCover = exactItunesMatch?.artwork.image || yt.artworkUrl || fallbackStudioMatch?.artwork.image;
      const extraFallbacks = [
        exactItunesMatch ? yt.artworkUrl : fallbackStudioMatch?.artwork.image,
      ];

      return {
        id: yt.id,
        title: yt.title,
        artistId: `yt-artist-${encodeURIComponent(yt.artistName)}`,
        artistName: yt.artistName,
        albumId: `yt-album-${encodeURIComponent(yt.albumTitle || exactItunesMatch?.albumTitle || yt.title)}`,
        albumTitle:
          yt.albumTitle && yt.albumTitle !== 'Single' && yt.albumTitle !== 'Singolo'
            ? yt.albumTitle
            : exactItunesMatch?.albumTitle || yt.albumTitle || yt.title,
        duration: yt.duration || 180,
        artwork: buildResilientArtwork(colors, {
          primaryUrl: primaryCover,
          videoId: yt.videoId,
          queryHint: `${yt.title} ${yt.artistName}`,
          extraFallbacks,
          pattern: 'mesh',
        }),
        explicit: Boolean(exactItunesMatch?.explicit),
        trackNumber: 1,
        videoId: yt.videoId
      };
    });

    const ytAlbums: Album[] = (ytData?.albums || []).map((ya: any) => {
      const colors = stringToColors(`${ya.artistName} ${ya.title}`);
      const yaTitle = normBaseTitle(ya.title);
      const yaArtist = normPrimaryArtist(ya.artistName);
      const itAlbumMatch = itunesAlbums.find((ia) => {
        const iaTitle = normBaseTitle(ia.title);
        const iaArtist = normPrimaryArtist(ia.artistName);
        const artistOk = isPlaceholderArtist(ya.artistName) || !yaArtist || !iaArtist || yaArtist === iaArtist;
        return artistOk && iaTitle === yaTitle;
      });
      return {
        id: ya.id,
        title: ya.title,
        artistId: `yt-artist-${encodeURIComponent(ya.artistName)}`,
        artistName: ya.artistName,
        year: ya.year || itAlbumMatch?.year || 2024,
        genre: itAlbumMatch?.genre || 'Music',
        artwork: buildResilientArtwork(colors, {
          primaryUrl: itAlbumMatch?.artwork.image || ya.artworkUrl,
          queryHint: `${ya.title} ${ya.artistName}`,
          extraFallbacks: [itAlbumMatch ? ya.artworkUrl : undefined],
          pattern: 'mesh',
        }),
        trackIds: []
      };
    });

    const ytArtists: Artist[] = (ytData?.artists || []).map((yar: any) => {
      const colors = stringToColors(yar.name);
      return {
        id: yar.id,
        name: yar.name,
        genre: yar.genre || 'Music',
        artwork: buildResilientArtwork(colors, {
          primaryUrl: yar.artworkUrl,
          pattern: 'circle',
          text: yar.name.slice(0, 2).toUpperCase(),
        }),
      };
    });

    // Merge: prefer YouTube Music (recent hits and full videoIds ready for playback)
    const combinedTracks = [...ytTracks];
    for (const it of itunesTracks) {
      const itBase = normBaseTitle(it.title);
      const itArtist = normPrimaryArtist(it.artistName);
      const itVariant = VARIANT_TAG_RE.test(it.title);
      const alreadyExists = combinedTracks.some((yt) => {
        const ytBase = normBaseTitle(yt.title);
        const ytArtist = normPrimaryArtist(yt.artistName);
        const artistOk = !ytArtist || !itArtist || ytArtist === itArtist || ytArtist.includes(itArtist) || itArtist.includes(ytArtist);
        return artistOk && ytBase === itBase && VARIANT_TAG_RE.test(yt.title) === itVariant;
      });
      if (!alreadyExists) {
        combinedTracks.push(it);
      }
    }

    const combinedAlbums = [...ytAlbums];
    for (const ia of itunesAlbums) {
      const iaTitle = ia.title.toLowerCase();
      const iaArtist = ia.artistName.toLowerCase();
      if (
        !combinedAlbums.some(
          (ya) =>
            ya.title.toLowerCase() === iaTitle &&
            (isPlaceholderArtist(ya.artistName) || ya.artistName.toLowerCase() === iaArtist),
        )
      ) {
        combinedAlbums.push(ia);
      }
    }

    const artistsMap = new Map<string, Artist>();
    for (const ya of ytArtists) {
      artistsMap.set(ya.id, ya);
    }
    for (const item of songData.results || []) {
      if (item.artistId) {
        const itArtist = mapItunesArtist(item);
        const nameLower = itArtist.name.toLowerCase();
        if (
          !artistsMap.has(itArtist.id) &&
          !Array.from(artistsMap.values()).some((a) => a.name.toLowerCase() === nameLower)
        ) {
          artistsMap.set(itArtist.id, itArtist);
        }
      }
    }

    // Enrich artists and albums with HD artwork via local proxy endpoints
    await Promise.all([
      ...Array.from(artistsMap.values()).map(async (art) => {
        if (!art.artwork.image) {
          try {
            const r = await fetch(`/api/artist-image?name=${encodeURIComponent(art.name)}`);
            if (r.ok) {
              const d = await r.json();
              if (d.url) art.artwork.image = d.url;
            }
          } catch (_) {}
        }
      }),
      ...combinedAlbums.slice(0, 8).map(async (alb) => {
        if (!alb.artwork.image) {
          try {
            const r = await fetch(`/api/album-image?q=${encodeURIComponent(`${alb.title} ${alb.artistName}`)}`);
            if (r.ok) {
              const d = await r.json();
              if (d.url) alb.artwork.image = d.url;
            }
          } catch (_) {}
        }
      })
    ]);

    return {
      tracks: combinedTracks,
      albums: combinedAlbums,
      artists: Array.from(artistsMap.values())
    };
  } catch (err) {
    console.error('Live music search error:', err);
    return { tracks: [], albums: [], artists: [] };
  }
}


/**
 * Fetch an album and its complete tracklist by iTunes collection ID or YouTube Music browse ID.
 */
export async function fetchLiveAlbum(collectionId: string): Promise<{ album: Album; tracks: Track[] } | null> {
  const cleanId = collectionId.replace('itunes-album-', '').replace('yt-album-', '');
  const isNumeric = /^\d+$/.test(cleanId);

  try {
    if (isNumeric) {
      const country = getStorefrontCountry();
      const res = await fetch(`https://itunes.apple.com/lookup?id=${cleanId}&country=${country}&entity=song`);
      if (!res.ok) return null;
      const data = await res.json();
      const results = data.results || [];
      if (results.length === 0) return null;

      const albumRaw = results.find((r: any) => r.wrapperType === 'collection') || results[0];
      const tracksRaw = results.filter((r: any) => r.wrapperType === 'track');

      const tracks = tracksRaw.map(mapItunesTrack);
      const album = mapItunesAlbum(albumRaw, tracks.map((t: Track) => t.id));

      return { album, tracks };
    } else if (/^(?:MPRE|OLAK|VL)/.test(cleanId)) {
      const cachedStub = getCatalogAlbum(collectionId);
      const res = await fetch(`/api/yt/browse?id=${encodeURIComponent(cleanId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.tracks) && data.tracks.length > 0) {
          const albumTitle = data.title || cachedStub?.title || 'Album';
          const artistName = data.artistName || cachedStub?.artistName || 'Artist';
          const albumArt = data.artworkUrl || cachedStub?.artwork?.image;
          const colors = stringToColors(albumTitle);
          const tracks: Track[] = data.tracks.map((yt: any, i: number) => ({
            id: yt.id,
            title: yt.title,
            artistId: `yt-artist-${encodeURIComponent(yt.artistName || artistName)}`,
            artistName: yt.artistName || artistName,
            albumId: collectionId,
            albumTitle,
            duration: yt.duration || 180,
            artwork: buildResilientArtwork(stringToColors(`${yt.artistName || artistName} ${yt.title}`), {
              primaryUrl: yt.artworkUrl || albumArt,
              videoId: yt.videoId,
              queryHint: `${albumTitle} ${yt.artistName || artistName}`,
              pattern: 'mesh',
            }),
            explicit: false,
            trackNumber: yt.trackNumber || i + 1,
            videoId: yt.videoId
          }));
          const album: Album = {
            id: collectionId,
            title: albumTitle,
            artistId: tracks[0]?.artistId || cachedStub?.artistId || 'yt-artist-unknown',
            artistName,
            year: data.year || cachedStub?.year || 2024,
            genre: 'Music',
            artwork: {
              image: albumArt || tracks[0]?.artwork.image,
              colors,
              pattern: 'mesh'
            },
            trackIds: tracks.map((t) => t.id)
          };
          return { album, tracks };
        }
      }
      // Fallback: if browseId returns no tracks, search using the known catalog title
      const fallbackQuery = cachedStub ? `${cachedStub.title} ${!isPlaceholderArtist(cachedStub.artistName) ? cachedStub.artistName : ''}`.trim() : cleanId;
      const searchRes = await fetch(`/api/yt/search?q=${encodeURIComponent(fallbackQuery + ' album')}`);
      if (!searchRes.ok) return null;
      const searchData = await searchRes.json();
      const tracks: Track[] = (searchData.tracks || []).slice(0, 15).map((yt: any, i: number) => ({
        id: yt.id,
        title: yt.title,
        artistId: `yt-artist-${encodeURIComponent(yt.artistName)}`,
        artistName: yt.artistName,
        albumId: collectionId,
        albumTitle: cachedStub?.title || yt.albumTitle || yt.title,
        duration: yt.duration || 180,
        artwork: {
          image: yt.artworkUrl || cachedStub?.artwork?.image,
          colors: stringToColors(`${yt.artistName} ${yt.title}`),
          pattern: 'mesh'
        },
        explicit: false,
        trackNumber: i + 1,
        videoId: yt.videoId
      }));
      if (tracks.length === 0 && !cachedStub) return null;
      const title = cachedStub?.title || tracks[0]?.albumTitle || 'Album';
      const album: Album = {
        id: collectionId,
        title,
        artistId: tracks[0]?.artistId || cachedStub?.artistId || 'yt-artist-unknown',
        artistName: cachedStub?.artistName || tracks[0]?.artistName || 'Artist',
        year: cachedStub?.year || 2024,
        genre: 'Music',
        artwork: {
          image: cachedStub?.artwork?.image || tracks[0]?.artwork.image,
          colors: stringToColors(title),
          pattern: 'mesh'
        },
        trackIds: tracks.map((t) => t.id)
      };
      return { album, tracks };
    } else {
      const cachedStub = getCatalogAlbum(collectionId);
      const albumTitle = cachedStub?.title || safeDecode(cleanId.replace(/^album-/, ''));
      const res = await fetch(`/api/yt/search?q=${encodeURIComponent(albumTitle + ' album')}`);
      if (!res.ok) return null;
      const data = await res.json();
      const tracks: Track[] = (data.tracks || []).slice(0, 15).map((yt: any, i: number) => {
        const colors = stringToColors(`${yt.artistName} ${yt.title}`);
        return {
          id: yt.id,
          title: yt.title,
          artistId: `yt-artist-${encodeURIComponent(yt.artistName)}`,
          artistName: yt.artistName,
          albumId: collectionId,
          albumTitle: albumTitle,
          duration: yt.duration || 180,
          artwork: {
            image: yt.artworkUrl,
            colors: colors,
            pattern: 'mesh'
          },
          explicit: false,
          trackNumber: i + 1,
          videoId: yt.videoId
        };
      });

      const first = tracks[0];
      const colors = stringToColors(albumTitle);
      let albumCover = cachedStub?.artwork?.image || first?.artwork.image;
      if (!albumCover) {
        try {
          const r = await fetch(`/api/album-image?q=${encodeURIComponent(`${albumTitle} ${first?.artistName || ''}`)}`);
          if (r.ok) {
            const d = await r.json();
            if (d.url) albumCover = d.url;
          }
        } catch (_) {}
      }

      const album: Album = {
        id: collectionId,
        title: albumTitle,
        artistId: first ? first.artistId : (cachedStub?.artistId || 'yt-artist-unknown'),
        artistName: cachedStub?.artistName && !isPlaceholderArtist(cachedStub.artistName) ? cachedStub.artistName : (first ? first.artistName : 'Artist'),
        year: cachedStub?.year || 2024,
        genre: 'Music',
        artwork: {
          image: albumCover,
          colors: colors,
          pattern: 'mesh'
        },
        trackIds: tracks.map((t) => t.id)
      };

      return { album, tracks };
    }
  } catch (err) {
    console.error('Live album fetch error:', err);
    return null;
  }
}

/**
 * Fetch an artist along with their albums and top tracks by ID or name.
 */
export async function fetchLiveArtist(
  artistId: string
): Promise<{ artist: Artist; albums: Album[]; topTracks: Track[] } | null> {
  const cleanId = artistId.replace('itunes-artist-', '').replace('yt-artist-', '');
  const isNumeric = /^\d+$/.test(cleanId);

  try {
    const country = getStorefrontCountry();
    if (isNumeric) {
      const [albumRes, songRes] = await Promise.all([
        fetch(`https://itunes.apple.com/lookup?id=${cleanId}&country=${country}&entity=album&limit=12`),
        fetch(`https://itunes.apple.com/lookup?id=${cleanId}&country=${country}&entity=song&limit=10`)
      ]);

      const albumData = albumRes.ok ? await albumRes.json() : { results: [] };
      const songData = songRes.ok ? await songRes.json() : { results: [] };

      if (!albumData.results?.length && !songData.results?.length) return null;

      const artistRaw = (albumData.results || []).find((r: any) => r.wrapperType === 'artist') ||
                        (songData.results || []).find((r: any) => r.wrapperType === 'artist') ||
                        albumData.results?.[0] || songData.results?.[0];
      const artist = mapItunesArtist(artistRaw);
      try {
        const r = await fetch(`/api/artist-image?name=${encodeURIComponent(artist.name)}`);
        if (r.ok) {
          const d = await r.json();
          if (d.url) artist.artwork.image = d.url;
        }
      } catch (_) {}

      const albums: Album[] = (albumData.results || [])
        .filter((r: any) => r.wrapperType === 'collection')
        .map(mapItunesAlbum)
        .sort((a: Album, b: Album) => (b.year || 0) - (a.year || 0));

      const topTracks: Track[] = (songData.results || [])
        .filter((r: any) => r.wrapperType === 'track')
        .map(mapItunesTrack);

      return { artist, albums, topTracks };
    } else if (cleanId.startsWith('UC')) {
      const cachedArtist = getCatalogArtist(artistId);
      const bRes = await fetch(`/api/yt/browse?id=${encodeURIComponent(cleanId)}`).catch(() => null);
      const bData = bRes && bRes.ok ? await bRes.json() : null;
      const artistName = bData?.artistName || bData?.title || cachedArtist?.name || 'Artist';

      const itunesRes = !isPlaceholderArtist(artistName)
        ? await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&country=${country}&entity=album&limit=12`).catch(() => null)
        : null;
      const itunesData = itunesRes && itunesRes.ok ? await itunesRes.json() : { results: [] };

      let thumb = bData?.artworkUrl || cachedArtist?.artwork?.image;
      if (!thumb && !isPlaceholderArtist(artistName)) {
        try {
          const r = await fetch(`/api/artist-image?name=${encodeURIComponent(artistName)}`);
          if (r.ok) {
            const d = await r.json();
            if (d.url) thumb = d.url;
          }
        } catch (_) {}
      }

      const artist: Artist = {
        id: artistId,
        name: artistName,
        genre: 'Music',
        artwork: {
          image: thumb,
          colors: stringToColors(artistName),
          pattern: 'circle',
          text: artistName.slice(0, 2).toUpperCase()
        }
      };

      const topTracks: Track[] = (bData?.tracks || []).slice(0, 12).map((yt: any, idx: number) => ({
        id: yt.id,
        title: yt.title,
        artistId,
        artistName: yt.artistName || artistName,
        albumId: `yt-album-${encodeURIComponent(yt.albumTitle || yt.title)}`,
        albumTitle: yt.albumTitle || yt.title,
        duration: yt.duration || 180,
        artwork: buildResilientArtwork(stringToColors(`${yt.artistName || artistName} ${yt.title}`), {
          primaryUrl: yt.artworkUrl || thumb,
          videoId: yt.videoId,
          queryHint: `${yt.title} ${yt.artistName || artistName}`,
          pattern: 'mesh',
        }),
        explicit: false,
        trackNumber: idx + 1,
        videoId: yt.videoId
      }));

      const ytAlbums: Album[] = (bData?.albums || []).map((ya: any) => ({
        id: ya.id,
        title: ya.title,
        artistId,
        artistName: ya.artistName || artistName,
        year: ya.year || 2024,
        genre: 'Music',
        artwork: {
          image: ya.artworkUrl,
          colors: stringToColors(`${ya.artistName || artistName} ${ya.title}`),
          pattern: 'mesh'
        },
        trackIds: []
      }));

      const itunesAlbums: Album[] = (itunesData.results || []).map((a: any) => mapItunesAlbum(a));
      const mergedAlbums = [
        ...ytAlbums,
        ...itunesAlbums.filter((ia) => !ytAlbums.some((ya) => ya.title.toLowerCase() === ia.title.toLowerCase()))
      ].sort((a, b) => (b.year || 0) - (a.year || 0));

      return { artist, albums: mergedAlbums, topTracks };
    } else {
      const cachedArtist = getCatalogArtist(artistId);
      const artistName = cachedArtist?.name || safeDecode(cleanId.replace(/^artist-/, ''));
      const [ytRes, itunesRes] = await Promise.all([
        fetch(`/api/yt/search?q=${encodeURIComponent(artistName)}`).catch(() => null),
        fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&country=${country}&entity=album&limit=12`).catch(() => null)
      ]);

      const [ytData, itunesData] = await Promise.all([
        ytRes && ytRes.ok ? ytRes.json() : null,
        itunesRes && itunesRes.ok ? itunesRes.json() : { results: [] }
      ]);

      const colors = stringToColors(artistName);
      let thumb = cachedArtist?.artwork?.image || ytData?.artists?.[0]?.artworkUrl || ytData?.tracks?.[0]?.artworkUrl;
      if (!thumb) {
        try {
          const r = await fetch(`/api/artist-image?name=${encodeURIComponent(artistName)}`);
          if (r.ok) {
            const d = await r.json();
            if (d.url) thumb = d.url;
          }
        } catch (_) {}
      }

      const artist: Artist = {
        id: artistId,
        name: artistName,
        genre: 'Music',
        artwork: {
          image: thumb,
          colors: colors,
          pattern: 'circle',
          text: artistName.slice(0, 2).toUpperCase()
        }
      };

      const topTracks: Track[] = (ytData?.tracks || []).slice(0, 10).map((yt: any) => {
        const c = stringToColors(`${yt.artistName} ${yt.title}`);
        return {
          id: yt.id,
          title: yt.title,
          artistId: artistId,
          artistName: yt.artistName,
          albumId: `yt-album-${encodeURIComponent(yt.albumTitle || yt.title)}`,
          albumTitle: yt.albumTitle || yt.title,
          duration: yt.duration || 180,
          artwork: buildResilientArtwork(c, {
            primaryUrl: yt.artworkUrl,
            videoId: yt.videoId,
            queryHint: `${yt.title} ${yt.artistName}`,
            pattern: 'mesh',
          }),
          explicit: false,
          trackNumber: 1,
          videoId: yt.videoId
        };
      });

      const itunesAlbums: Album[] = (itunesData.results || []).map((a: any) => mapItunesAlbum(a));
      const ytAlbums: Album[] = (ytData?.albums || []).map((ya: any) => {
        const c = stringToColors(`${ya.artistName} ${ya.title}`);
        return {
          id: ya.id,
          title: ya.title,
          artistId: artistId,
          artistName: ya.artistName,
          year: ya.year || 2024,
          genre: 'Music',
          artwork: {
            image: ya.artworkUrl,
            colors: c,
            pattern: 'mesh'
          },
          trackIds: []
        };
      });

      return {
        artist,
        albums: [
          ...ytAlbums,
          ...itunesAlbums.filter((ia) => !ytAlbums.some((ya) => ya.title.toLowerCase() === ia.title.toLowerCase()))
        ].sort((a, b) => (b.year || 0) - (a.year || 0)),
        topTracks
      };
    }
  } catch (err) {
    console.error('Live artist fetch error:', err);
    return null;
  }
}
