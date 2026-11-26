import type { LyricLine } from '../types';

const lyricsCache = new Map<string, LyricLine[] | null>();

function cacheLyrics(key: string, lines: LyricLine[] | null) {
  if (lyricsCache.has(key)) lyricsCache.delete(key);
  if (lyricsCache.size >= 150) {
    const firstKey = lyricsCache.keys().next().value;
    if (firstKey) lyricsCache.delete(firstKey);
  }
  lyricsCache.set(key, lines);
}

/** Strip tags like feat/live/remix/official from track title to improve lookup matching. */
function cleanQuery(str: string): string {
  return str
    .replace(/\s*[\(\[](feat|ft|with|prod|official|remix|version|deluxe|remastered).*?[\)\]]/gi, '')
    .trim();
}

async function fetchWithTimeout(url: string, timeoutMs = 7000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Parse standard LRC format ([mm:ss.xx] text and multi-timestamp lines) into a sorted LyricLine array.
 */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const raw of lrc.split('\n')) {
    const matches = [...raw.matchAll(tagRegex)];
    if (matches.length === 0) continue;
    const text = raw.replace(tagRegex, '').trim();
    for (const match of matches) {
      const min = parseInt(match[1], 10);
      const sec = parseInt(match[2], 10);
      const ms = match[3] ? parseFloat('0.' + match[3].padEnd(3, '0')) : 0;
      const time = Math.round((min * 60 + sec + ms) * 100) / 100;
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

function extractLyricsFromItem(item: any): LyricLine[] | undefined {
  if (!item) return undefined;
  if (typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim()) {
    const parsed = parseLrc(item.syncedLyrics);
    if (parsed.length > 0) return parsed;
  }
  if (typeof item.plainLyrics === 'string' && item.plainLyrics.trim()) {
    const plainLines: LyricLine[] = item.plainLyrics
      .split('\n')
      .map((text: string, i: number) => ({ time: i * 5, text: text.trim() }))
      .filter((l: LyricLine) => l.text.length > 0);
    if (plainLines.length > 0) return plainLines;
  }
  return undefined;
}

function pickBestLyricsMatch(list: unknown, duration?: number): LyricLine[] | undefined {
  if (!Array.isArray(list) || list.length === 0) return undefined;
  const items = list.filter((x): x is Record<string, any> => Boolean(x && typeof x === 'object'));
  if (items.length === 0) return undefined;

  const hasDuration = typeof duration === 'number' && Number.isFinite(duration) && duration > 0;
  const withinDuration = (x: Record<string, any>) =>
    hasDuration && typeof x.duration === 'number' && Math.abs(x.duration - duration) <= 5;
  const hasSynced = (x: Record<string, any>) =>
    typeof x.syncedLyrics === 'string' && x.syncedLyrics.trim().length > 0;
  const hasPlain = (x: Record<string, any>) =>
    typeof x.plainLyrics === 'string' && x.plainLyrics.trim().length > 0;

  const candidates = [
    items.find((x) => hasSynced(x) && withinDuration(x)),
    items.find(hasSynced),
    items.find((x) => hasPlain(x) && withinDuration(x)),
    items.find(hasPlain),
  ];

  for (const item of candidates) {
    if (!item) continue;
    const lines = extractLyricsFromItem(item);
    if (lines) return lines;
  }
  return undefined;
}

/**
 * Search and return synced or plain lyrics from LRCLIB.
 */
export async function fetchLyrics(
  title: string,
  artist: string,
  duration?: number
): Promise<LyricLine[] | undefined> {
  const key = `${artist.toLowerCase()} - ${title.toLowerCase()}`;
  if (lyricsCache.has(key)) {
    const hit = lyricsCache.get(key) ?? null;
    lyricsCache.delete(key);
    lyricsCache.set(key, hit);
    return hit ?? undefined;
  }

  const cleanTitle = cleanQuery(title);
  const cleanArtist = cleanQuery(artist);
  if (!cleanTitle) return undefined;

  try {
    // 1. Structured search by title and artist (always returns 200 OK without 404 console noise)
    const exactParams = new URLSearchParams({ track_name: cleanTitle });
    if (cleanArtist) exactParams.set('artist_name', cleanArtist);
    const exactUrl = `https://lrclib.net/api/search?${exactParams.toString()}`;
    const res = await fetchWithTimeout(exactUrl);
    if (res.ok) {
      const list = await res.json();
      const lines = pickBestLyricsMatch(list, duration);
      if (lines) {
        cacheLyrics(key, lines);
        return lines;
      }
    }

    // 2. Fallback to free-text search
    const fallbackQuery = `${cleanArtist} ${cleanTitle}`.trim();
    const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(fallbackQuery)}`;
    const searchRes = await fetchWithTimeout(searchUrl);
    if (searchRes.ok) {
      const list = await searchRes.json();
      const lines = pickBestLyricsMatch(list, duration);
      if (lines) {
        cacheLyrics(key, lines);
        return lines;
      }
      cacheLyrics(key, null);
    }
  } catch (err) {
    console.warn('Error fetching lyrics from LRCLIB:', err);
  }

  return undefined;
}
