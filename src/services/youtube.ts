const videoIdsCache = new Map<string, string[]>();
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLACEHOLDER_ARTIST_RE = /^(?:artista(?:\s+sconosciuto)?|unknown(?:\s+artist)?|various(?:\s+artists)?|sconosciuto|artist)$/i;

function cacheVideoIds(key: string, ids: string[]) {
  if (videoIdsCache.has(key)) videoIdsCache.delete(key);
  if (videoIdsCache.size >= 250) {
    const firstKey = videoIdsCache.keys().next().value;
    if (firstKey) videoIdsCache.delete(firstKey);
  }
  videoIdsCache.set(key, ids);
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolve a song into ordered YouTube videoId candidates by relevance.
 */
export async function resolveYouTubeCandidates(title: string, artist: string): Promise<string[]> {
  const cleanTitle = (title || '').trim();
  const rawArtist = (artist || '').trim();
  const cleanArtist = PLACEHOLDER_ARTIST_RE.test(rawArtist) ? '' : rawArtist;
  const query = `${cleanArtist} ${cleanTitle} audio`.trim();
  if (!cleanTitle) return [];
  const cacheKey = query.toLowerCase();

  if (videoIdsCache.has(cacheKey)) {
    const hit = videoIdsCache.get(cacheKey)!;
    videoIdsCache.delete(cacheKey);
    videoIdsCache.set(cacheKey, hit);
    return hit;
  }

  // 1. Try local Vite proxy endpoint /api/yt/search
  try {
    const data = await fetchJsonWithTimeout(`/api/yt/search?q=${encodeURIComponent(query)}`, 8000);
    if (data && Array.isArray(data.videoIds)) {
      const validIds = data.videoIds.filter((id: unknown): id is string => typeof id === 'string' && VIDEO_ID_RE.test(id));
      if (validIds.length > 0) {
        cacheVideoIds(cacheKey, validIds);
        return validIds;
      }
    }
  } catch (err) {
    console.warn('Local /api/yt/search endpoint unavailable, trying fallback:', err);
  }

  // 2. Fallback to public Invidious instances
  const fallbackMirrors = [
    'https://yt.artemislena.eu',
    'https://inv.nadeko.net',
    'https://invidious.jing.rocks'
  ];

  for (const mirror of fallbackMirrors) {
    const results = await fetchJsonWithTimeout(
      `${mirror}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
      3500
    );
    if (Array.isArray(results) && results.length > 0) {
      const ids = results
        .map((r: any) => r?.videoId)
        .filter((id: unknown): id is string => typeof id === 'string' && VIDEO_ID_RE.test(id));
      if (ids.length > 0) {
        cacheVideoIds(cacheKey, ids);
        return ids;
      }
    }
  }

  return [];
}

/**
 * Resolve the primary YouTube videoId for a song.
 */
export async function resolveYouTubeVideoId(title: string, artist: string): Promise<string | null> {
  const list = await resolveYouTubeCandidates(title, artist);
  return list[0] || null;
}
