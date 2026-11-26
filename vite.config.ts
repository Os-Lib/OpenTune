import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { streamPlugin } from './server/stream.ts';
import { radioPlugin } from './server/radio.ts';
import { connectPlugin } from './server/connect.ts';

function parseDurationSec(str?: string): number {
  if (!str) return 180;
  const parts = str.trim().split(':').map(Number);
  if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 180;
}

function getHighResThumb(url?: string): string | undefined {
  if (!url) return undefined;
  return url
    .replace(/=w\d+-h\d+(-[a-z0-9-]+)?$/i, '=w544-h544-l90-rj')
    .replace(/=s\d+(-[a-z0-9-]+)?$/i, '=s544')
    .replace(/(hq|mq|sd)default\.jpg.*/i, 'hqdefault.jpg');
}

function extractYtThumb(thumbNode: any, fallbackVideoId?: string): string | undefined {
  const list =
    thumbNode?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    thumbNode?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails;
  const raw = Array.isArray(list) && list.length > 0 ? list[list.length - 1]?.url : undefined;
  return getHighResThumb(raw) || (fallbackVideoId ? `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg` : undefined);
}

const ALLOWED_THUMB_HOSTS = [
  /(?:^|\.)googleusercontent\.com$/i,
  /(?:^|\.)ggpht\.com$/i,
  /(?:^|\.)ytimg\.com$/i,
  /(?:^|\.)mzstatic\.com$/i,
  /(?:^|\.)apple\.com$/i,
  /(?:^|\.)dzcdn\.net$/i,
  /^images\.unsplash\.com$/i,
];
const THUMB_VID_RE = /^[a-zA-Z0-9_-]{11}$/;

function isAllowedThumbUrl(raw?: string | null): URL | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_THUMB_HOSTS.some((re) => re.test(parsed.hostname))) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(input: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const YT_SUB_META_NOISE_RE = /^(?:song|brano|video|album|single|singolo|ep|artista|artist|podcast|episodio|episode)$/i;
const YT_SUB_VIEWS_RE = /\b(?:views|plays|visualizzazioni|ascolti|riproduzioni|subscribers|iscritti)\b/i;
const YT_DURATION_RE = /^\d+(?::\d{2}){1,2}$/;

function cleanSubtitleParts(runs: any[]): string[] {
  return runs
    .map((r: any) => (typeof r?.text === 'string' ? r.text : ''))
    .join('')
    .split(/\s*•\s*/)
    .map((s: string) => s.trim())
    .filter((s: string) => Boolean(s) && !YT_SUB_META_NOISE_RE.test(s) && !YT_SUB_VIEWS_RE.test(s));
}

function ytBrowseHeaders() {
  return {
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  };
}

function ytContext() {
  return {
    client: {
      clientName: 'WEB_REMIX',
      clientVersion: '1.20240101.01.00',
      hl: 'en',
      gl: 'US'
    }
  };
}

function collectObjectsByKey(node: unknown, key: string, out: any[] = []): any[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectObjectsByKey(item, key, out);
    return out;
  }
  const rec = node as Record<string, any>;
  if (rec[key] && typeof rec[key] === 'object') out.push(rec[key]);
  for (const k of Object.keys(rec)) {
    collectObjectsByKey(rec[k], key, out);
  }
  return out;
}


function ytSearchPlugin(): Plugin {
  return {
    name: 'yt-search-proxy',
    configureServer(server) {
      // 1. User library sync endpoint across devices (Desktop & Mobile)
      server.middlewares.use('/api/sync', async (req: any, res: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        const dataDir = path.resolve(process.cwd(), 'data');
        const syncFile = path.join(dataDir, 'user-library.json');

        if (req.method === 'GET') {
          try {
            if (fs.existsSync(syncFile)) {
              const content = fs.readFileSync(syncFile, 'utf8');
              const parsed = JSON.parse(content);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                res.statusCode = 200;
                res.end(JSON.stringify({ favorites: [], playlists: [], ...parsed }));
                return;
              }
            }
          } catch (_) {}
          res.statusCode = 200;
          res.end(JSON.stringify({ favorites: [], playlists: [] }));
          return;
        }

        if (req.method === 'POST') {
          let body = '';
          let finished = false;
          req.on('error', () => {
            finished = true;
            if (!res.writableEnded) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Stream read error' }));
            }
          });
          req.on('data', (chunk: any) => {
            if (finished) return;
            body += chunk;
            if (body.length > 5 * 1024 * 1024) {
              finished = true;
              res.statusCode = 413;
              res.end(JSON.stringify({ error: 'Payload too large' }));
              req.destroy();
            }
          });
          req.on('end', () => {
            if (finished) return;
            finished = true;
            let parsed: unknown;
            try {
              parsed = JSON.parse(body);
            } catch (err: any) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: err?.message || 'Invalid JSON' }));
              return;
            }
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Expected JSON object' }));
              return;
            }
            try {
              if (!fs.existsSync(dataDir)) {
                fs.mkdirSync(dataDir, { recursive: true });
              }
              let existing: Record<string, unknown> = {};
              if (fs.existsSync(syncFile)) {
                try {
                  const raw = JSON.parse(fs.readFileSync(syncFile, 'utf8'));
                  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                    existing = raw;
                  }
                } catch (_) {}
              }
              const incoming = parsed as Record<string, unknown>;
              const merged: Record<string, any> = { favorites: [], playlists: [], ...existing, ...incoming };
              const referencedIds = new Set<string>();
              if (Array.isArray(merged.favorites)) {
                for (const fid of merged.favorites) {
                  if (typeof fid === 'string' && fid) referencedIds.add(fid);
                }
              }
              if (Array.isArray(merged.playlists)) {
                for (const pl of merged.playlists) {
                  if (pl && Array.isArray(pl.trackIds)) {
                    for (const tid of pl.trackIds) {
                      if (typeof tid === 'string' && tid) referencedIds.add(tid);
                    }
                  }
                }
              }
              const trackMap = new Map<string, any>();
              if (Array.isArray(existing.tracks)) {
                for (const tr of existing.tracks as any[]) {
                  if (tr && typeof tr.id === 'string' && referencedIds.has(tr.id)) trackMap.set(tr.id, tr);
                }
              }
              if (Array.isArray(incoming.tracks)) {
                for (const tr of incoming.tracks as any[]) {
                  if (tr && typeof tr.id === 'string' && referencedIds.has(tr.id)) trackMap.set(tr.id, tr);
                }
              }
              merged.tracks = Array.from(trackMap.values());
              const tmpFile = syncFile + '.tmp-' + process.pid + '-' + Date.now();
              fs.writeFileSync(tmpFile, JSON.stringify(merged, null, 2), 'utf8');
              fs.renameSync(tmpFile, syncFile);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, updated: Date.now() }));
            } catch (err: any) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err?.message || 'Write failed' }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Method not allowed' }));
      });

      // 1.1 High-res artist photo provider via Deezer
      const artistImgCache = new Map<string, string>();
      server.middlewares.use('/api/artist-image', async (req: any, res: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const url = new URL(req.url || '', 'http://localhost');
          const name = url.searchParams.get('name');
          if (!name) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing name' }));
            return;
          }
          const lower = name.toLowerCase().trim();
          if (artistImgCache.has(lower)) {
            const cached = artistImgCache.get(lower)!;
            artistImgCache.delete(lower);
            artistImgCache.set(lower, cached);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, url: cached }));
            return;
          }
          const dRes = await fetchWithTimeout(`https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}`, {}, 6000);
          if (dRes.ok) {
            const data = await dRes.json();
            const pic = data.data?.[0]?.picture_big || data.data?.[0]?.picture_xl || data.data?.[0]?.picture_medium;
            if (pic) {
              artistImgCache.delete(lower);
              if (artistImgCache.size >= 300) artistImgCache.delete(artistImgCache.keys().next().value as string);
              artistImgCache.set(lower, pic);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, url: pic }));
              return;
            }
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ success: false, url: null }));
        } catch (e: any) {
          res.statusCode = 200;
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });

      // 1.2 High-res album cover provider via Deezer
      const albumImgCache = new Map<string, string>();
      server.middlewares.use('/api/album-image', async (req: any, res: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }
        try {
          const url = new URL(req.url || '', 'http://localhost');
          const q = url.searchParams.get('q');
          if (!q) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing query q' }));
            return;
          }
          const lower = q.toLowerCase().trim();
          if (albumImgCache.has(lower)) {
            const cached = albumImgCache.get(lower)!;
            albumImgCache.delete(lower);
            albumImgCache.set(lower, cached);
            res.statusCode = 200;
            res.end(JSON.stringify({ success: true, url: cached }));
            return;
          }
          const dRes = await fetchWithTimeout(`https://api.deezer.com/search/album?q=${encodeURIComponent(q)}`, {}, 6000);
          if (dRes.ok) {
            const data = await dRes.json();
            const cover = data.data?.[0]?.cover_big || data.data?.[0]?.cover_xl || data.data?.[0]?.cover_medium;
            if (cover) {
              albumImgCache.delete(lower);
              if (albumImgCache.size >= 300) albumImgCache.delete(albumImgCache.keys().next().value as string);
              albumImgCache.set(lower, cover);
              res.statusCode = 200;
              res.end(JSON.stringify({ success: true, url: cover }));
              return;
            }
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ success: false, url: null }));
        } catch (e: any) {
          res.statusCode = 200;
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });

      // 1.3 Anti-429 artwork proxy with LRU memory cache, request deduplication, and multi-CDN fallback (Deezer / ytimg)
      const thumbCache = new Map<string, { buf: Buffer; ct: string }>();
      const thumbInflight = new Map<string, Promise<{ buf: Buffer; ct: string } | null>>();
      let activeGoogleThumbs = 0;
      const googleThumbQueue: Array<() => void> = [];

      const acquireGoogleSlot = (): Promise<void> => {
        if (activeGoogleThumbs < 4) {
          activeGoogleThumbs++;
          return Promise.resolve();
        }
        return new Promise((resolve) => googleThumbQueue.push(resolve));
      };
      const releaseGoogleSlot = () => {
        const next = googleThumbQueue.shift();
        if (next) next();
        else activeGoogleThumbs = Math.max(0, activeGoogleThumbs - 1);
      };

      const fetchThumbBytes = async (targetUrl: string): Promise<{ buf: Buffer; ct: string } | null> => {
        const parsed = isAllowedThumbUrl(targetUrl);
        if (!parsed) return null;
        const isGoogle = /(?:googleusercontent|ggpht)\.com$/i.test(parsed.hostname);
        if (isGoogle) await acquireGoogleSlot();
        try {
          const attempt = async (u: string) => {
            const r = await fetchWithTimeout(
              u,
              {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                  Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
                },
                referrerPolicy: 'no-referrer',
              },
              7000,
            );
            if (!r.ok) return { status: r.status, hit: null as { buf: Buffer; ct: string } | null };
            const ct = (r.headers.get('content-type') || '').toLowerCase();
            if (!ct.startsWith('image/')) return { status: 415, hit: null };
            const ab = await r.arrayBuffer();
            if (ab.byteLength < 200 || ab.byteLength > 5 * 1024 * 1024) return { status: 422, hit: null };
            return { status: 200, hit: { buf: Buffer.from(ab), ct } };
          };

          let res = await attempt(parsed.toString());
          if (!res.hit && isGoogle && (res.status === 429 || res.status >= 500)) {
            await new Promise((r) => setTimeout(r, 350));
            const altHost = parsed.hostname.startsWith('yt3.')
              ? parsed.toString().replace('://yt3.googleusercontent.com/', '://lh3.googleusercontent.com/')
              : parsed.toString();
            res = await attempt(altHost);
          }
          return res.hit;
        } catch {
          return null;
        } finally {
          if (isGoogle) releaseGoogleSlot();
        }
      };

      server.middlewares.use('/api/thumb', async (req: any, res: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405;
          res.end('Method not allowed');
          return;
        }

        const reqUrl = new URL(req.url || '', 'http://localhost');
        const u = reqUrl.searchParams.get('u')?.trim() || '';
        const v = reqUrl.searchParams.get('v')?.trim() || '';
        const q = reqUrl.searchParams.get('q')?.trim() || '';

        if (!u && !v && !q) {
          res.statusCode = 400;
          res.end('Missing parameters');
          return;
        }
        if (u && !isAllowedThumbUrl(u)) {
          res.statusCode = 400;
          res.end('Disallowed image host');
          return;
        }

        const cacheKey = `${u}|${v}|${q}`;
        const cached = thumbCache.get(cacheKey);
        if (cached) {
          thumbCache.delete(cacheKey);
          thumbCache.set(cacheKey, cached);
          res.statusCode = 200;
          res.setHeader('Content-Type', cached.ct);
          res.setHeader('Content-Length', String(cached.buf.length));
          res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
          res.end(req.method === 'HEAD' ? undefined : cached.buf);
          return;
        }

        let job = thumbInflight.get(cacheKey);
        if (!job) {
          job = (async () => {
            if (u) {
              const primary = await fetchThumbBytes(u);
              if (primary) return primary;
            }
            if (q) {
              const qLower = q.toLowerCase();
              let dzCover = albumImgCache.get(qLower);
              if (!dzCover) {
                try {
                  const dRes = await fetchWithTimeout(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=3`, {}, 5000);
                  if (dRes.ok) {
                    const dData = await dRes.json();
                    dzCover =
                      dData.data?.[0]?.album?.cover_big ||
                      dData.data?.[0]?.album?.cover_xl ||
                      dData.data?.[0]?.album?.cover_medium;
                    if (dzCover) {
                      if (albumImgCache.size >= 300) albumImgCache.delete(albumImgCache.keys().next().value as string);
                      albumImgCache.set(qLower, dzCover);
                    }
                  }
                } catch {}
              }
              if (dzCover) {
                const dzHit = await fetchThumbBytes(dzCover);
                if (dzHit) return dzHit;
              }
            }
            if (v && THUMB_VID_RE.test(v)) {
              const ytHit = await fetchThumbBytes(`https://i.ytimg.com/vi/${v}/hqdefault.jpg`);
              if (ytHit) return ytHit;
            }
            return null;
          })().finally(() => {
            thumbInflight.delete(cacheKey);
          });
          thumbInflight.set(cacheKey, job);
        }

        const resolved = await job;
        if (!resolved) {
          res.statusCode = 404;
          res.setHeader('Cache-Control', 'no-store');
          res.end();
          return;
        }

        if (thumbCache.size >= 350) {
          thumbCache.delete(thumbCache.keys().next().value as string);
        }
        thumbCache.set(cacheKey, resolved);
        res.statusCode = 200;
        res.setHeader('Content-Type', resolved.ct);
        res.setHeader('Content-Length', String(resolved.buf.length));
        res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
        res.end(req.method === 'HEAD' ? undefined : resolved.buf);
      });

      // 2. YouTube Music search proxy
      server.middlewares.use('/api/yt/search', async (req: any, res: any) => {

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const url = new URL(req.url || '', 'http://localhost');
          const query = url.searchParams.get('q');
          if (!query) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing query parameter q' }));
            return;
          }

          const [resTop, resSongs] = await Promise.all([
            fetchWithTimeout('https://music.youtube.com/youtubei/v1/search', {
              method: 'POST',
              headers: ytBrowseHeaders(),
              body: JSON.stringify({
                context: ytContext(),
                query: query
              })
            }, 8000).catch(() => null),
            fetchWithTimeout('https://music.youtube.com/youtubei/v1/search', {
              method: 'POST',
              headers: ytBrowseHeaders(),
              body: JSON.stringify({
                context: ytContext(),
                query: query,
                params: 'EgWKAQIIAWoSEAQQAxAQEAUQCRAKEA4QERAV'
              })
            }, 8000).catch(() => null)
          ]);

          const [dTop, dSongs] = await Promise.all([
            resTop && resTop.ok ? (resTop.json() as Promise<any>) : ({} as any),
            resSongs && resSongs.ok ? (resSongs.json() as Promise<any>) : ({} as any)
          ]);

          const tracks: any[] = [];
          const artists: any[] = [];
          const albums: any[] = [];
          const seenVideoIds = new Set<string>();

          // 1. Extract official studio song list first from dSongs (100% embeddable without VEVO restrictions)
          const songSections = dSongs.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
          for (const s of songSections) {
            if (s.musicShelfRenderer) {
              for (const item of s.musicShelfRenderer.contents || []) {
                const flex = item.musicResponsiveListItemRenderer;
                if (!flex) continue;
                const title = flex.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
                const runs2 = flex.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
                const cleanParts = cleanSubtitleParts(runs2);
                const lastPart = cleanParts[cleanParts.length - 1] || '';
                const durStr = YT_DURATION_RE.test(lastPart) ? lastPart : undefined;
                const metaParts = durStr ? cleanParts.slice(0, -1) : cleanParts;
                const artist = metaParts[0] || 'Artist';
                const album = metaParts.length >= 2 ? metaParts[1] : 'Single';
                const duration = parseDurationSec(durStr);
                const videoId = flex.playlistItemData?.videoId || flex.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
                const thumb = extractYtThumb(flex.thumbnail, videoId);

                const artistRun = runs2.find((r: any) => typeof r?.navigationEndpoint?.browseEndpoint?.browseId === 'string' && r.navigationEndpoint.browseEndpoint.browseId.startsWith('UC'));
                const artistBrowseId = artistRun?.navigationEndpoint?.browseEndpoint?.browseId as string | undefined;
                const albumRun = runs2.find((r: any) => typeof r?.navigationEndpoint?.browseEndpoint?.browseId === 'string' && /^(?:MPRE|OLAK)/.test(r.navigationEndpoint.browseEndpoint.browseId));
                const albumBrowseId = albumRun?.navigationEndpoint?.browseEndpoint?.browseId as string | undefined;

                if (videoId && title && !seenVideoIds.has(videoId)) {
                  seenVideoIds.add(videoId);
                  tracks.push({
                    id: 'yt-' + videoId,
                    title,
                    artistName: artist,
                    albumTitle: album,
                    duration,
                    videoId,
                    artworkUrl: thumb
                  });

                  if (artistBrowseId && artist && artist !== 'Artist' && artist !== 'Artista' && !artists.some((a) => a.name.toLowerCase() === artist.toLowerCase())) {
                    artists.push({
                      id: 'yt-artist-' + artistBrowseId,
                      name: artist,
                      genre: 'Music',
                      artworkUrl: thumb
                    });
                  }

                  if (album && album !== 'Single' && album !== 'Singolo' && !albums.some(a => a.title.toLowerCase() === album.toLowerCase())) {
                    albums.push({
                      id: albumBrowseId ? 'yt-album-' + albumBrowseId : 'yt-album-' + encodeURIComponent(album),
                      title: album,
                      artistName: artist,
                      year: 2024,
                      artworkUrl: thumb
                    });
                  }
                }
              }
            }
          }

          // 2. Extract top result card, artists and albums from dTop
          const topSections = dTop.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
          for (const s of topSections) {
            if (s.musicCardShelfRenderer) {
              const card = s.musicCardShelfRenderer;
              const title = card.title?.runs?.[0]?.text;
              const subRuns = card.subtitle?.runs || [];
              const isArtistCard = subRuns.some((r: any) => r.text?.toLowerCase().includes('artista') || r.text?.toLowerCase().includes('artist'));
              const cleanTop = cleanSubtitleParts(subRuns);
              const durRun = cleanTop.find((p: string) => YT_DURATION_RE.test(p));
              const artist = cleanTop.find((p: string) => p !== durRun) || 'Artist';
              const duration = parseDurationSec(durRun);
              const videoId = card.onTap?.watchEndpoint?.videoId || card.buttons?.[0]?.buttonRenderer?.command?.watchEndpoint?.videoId;
              const thumb = extractYtThumb(card.thumbnail, videoId);

              if (isArtistCard && title) {
                const browseId = card.onTap?.browseEndpoint?.browseId || 'artist-' + encodeURIComponent(title);
                if (!artists.some((a) => a.name.toLowerCase() === title.toLowerCase())) {
                  artists.push({
                    id: 'yt-artist-' + browseId,
                    name: title,
                    genre: 'Music',
                    artworkUrl: thumb
                  });
                }
              } else if (videoId && title && !seenVideoIds.has(videoId)) {
                seenVideoIds.add(videoId);
                tracks.push({
                  id: 'yt-' + videoId,
                  title,
                  artistName: artist,
                  albumTitle: title,
                  duration,
                  videoId,
                  artworkUrl: thumb
                });
              }
            }

            // Extract Artists and Albums shelves
            if (s.musicShelfRenderer) {
              const shelfTitle = s.musicShelfRenderer.title?.runs?.[0]?.text?.toLowerCase() || '';
              if (shelfTitle.includes('artist')) {
                for (const item of (s.musicShelfRenderer.contents || []).slice(0, 6)) {
                  const flex = item.musicResponsiveListItemRenderer;
                  const name = flex?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
                  if (!name) continue;
                  const browseId = flex?.navigationEndpoint?.browseEndpoint?.browseId || 'artist-' + encodeURIComponent(name);
                  const thumb = extractYtThumb(flex?.thumbnail);
                  const existing = artists.find(a => a.name.toLowerCase() === name.toLowerCase());
                  if (!existing) {
                    artists.push({
                      id: 'yt-artist-' + browseId,
                      name,
                      genre: 'Music',
                      artworkUrl: thumb
                    });
                  } else if (existing.id.startsWith('yt-artist-artist-') && browseId.startsWith('UC')) {
                    existing.id = 'yt-artist-' + browseId;
                    if (thumb) existing.artworkUrl = thumb;
                  }
                }
              } else if (shelfTitle.includes('album') || shelfTitle.includes('singol') || shelfTitle.includes('single')) {
                for (const item of (s.musicShelfRenderer.contents || []).slice(0, 8)) {
                  const flex = item.musicResponsiveListItemRenderer;
                  const title = flex?.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
                  if (!title) continue;
                  const runs2 = flex?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
                  const cleanAlb = cleanSubtitleParts(runs2);
                  const yearToken = cleanAlb.find((p: string) => /^(?:19|20)\d{2}$/.test(p));
                  const artist = cleanAlb.find((p: string) => p !== yearToken) || 'Artist';
                  const year = yearToken ? parseInt(yearToken, 10) : 2024;
                  const browseId = flex?.navigationEndpoint?.browseEndpoint?.browseId || 'album-' + encodeURIComponent(title);
                  const thumb = extractYtThumb(flex?.thumbnail);
                  const existingIdx = albums.findIndex(a => a.title.toLowerCase() === title.toLowerCase());
                  if (existingIdx === -1) {
                    albums.push({
                      id: 'yt-album-' + browseId,
                      title,
                      artistName: artist,
                      year,
                      artworkUrl: thumb
                    });
                  } else if (/^(?:MPRE|OLAK)/.test(browseId) && !/^yt-album-(?:MPRE|OLAK)/.test(albums[existingIdx].id)) {
                    albums[existingIdx] = {
                      id: 'yt-album-' + browseId,
                      title,
                      artistName: artist !== 'Artist' && artist !== 'Artista' ? artist : albums[existingIdx].artistName,
                      year,
                      artworkUrl: thumb || albums[existingIdx].artworkUrl
                    };
                  }
                }
              }
            }
          }

          // Regex fallback for any remaining videoIds
          const str = JSON.stringify(dTop) + JSON.stringify(dSongs);
          const regex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
          const matches: string[] = [];
          let m: RegExpExecArray | null;
          while ((m = regex.exec(str)) !== null) {
            matches.push(m[1]);
          }
          const trackVideoIds = tracks.map((t) => t.videoId).filter(Boolean);
          const allUniqueVideoIds = trackVideoIds.length > 0
            ? [...new Set(trackVideoIds)]
            : [...new Set(matches)];

          res.statusCode = 200;
          res.end(JSON.stringify({
            success: true,
            videoId: tracks[0]?.videoId || allUniqueVideoIds[0] || null,
            videoIds: allUniqueVideoIds.slice(0, 15),
            tracks: tracks.slice(0, 25),
            artists: artists.slice(0, 6),
            albums: albums.slice(0, 8)
          }));
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: message }));
        }
      });

      // 2.1 YouTube Music browse proxy for artists (UC...) and albums (MPREb_... / OLAK...)
      server.middlewares.use('/api/yt/browse', async (req: any, res: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const url = new URL(req.url || '', 'http://localhost');
          const rawId = url.searchParams.get('id')?.trim();
          if (!rawId) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'Missing browse id' }));
            return;
          }

          const strippedId = rawId.replace(/^yt-(?:album|artist|playlist)-/, '');
          const browseId = strippedId.startsWith('OLAK') ? 'VL' + strippedId : strippedId;
          const bRes = await fetchWithTimeout('https://music.youtube.com/youtubei/v1/browse', {
            method: 'POST',
            headers: ytBrowseHeaders(),
            body: JSON.stringify({ context: ytContext(), browseId })
          }, 9000);

          if (!bRes.ok) {
            res.statusCode = bRes.status;
            res.end(JSON.stringify({ success: false, error: `YT browse HTTP ${bRes.status}` }));
            return;
          }

          const data = await bRes.json() as any;

          // Common header renderers: responsiveHeader, detailHeader, immersiveHeader, or visualHeader
          const responsiveHeader = collectObjectsByKey(data, 'musicResponsiveHeaderRenderer')[0];
          const detailHeader = collectObjectsByKey(data, 'musicDetailHeaderRenderer')[0];
          const immersiveHeader = collectObjectsByKey(data, 'musicImmersiveHeaderRenderer')[0];
          const visualHeader = collectObjectsByKey(data, 'musicVisualHeaderRenderer')[0];

          const header = responsiveHeader || detailHeader || immersiveHeader || visualHeader;
          const title = header?.title?.runs?.map((r: any) => r.text).join('') || '';
          const headerThumbs = header?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails
            || header?.thumbnail?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails;
          const headerThumb = getHighResThumb(headerThumbs?.slice(-1)[0]?.url);

          const subtitleRuns = header?.subtitle?.runs || header?.straplineTextOne?.runs || [];
          const subtitleParts = cleanSubtitleParts(subtitleRuns);
          const yearToken = subtitleParts.find((p: string) => /^(?:19|20)\d{2}$/.test(p));
          const year = yearToken ? parseInt(yearToken, 10) : undefined;
          const strapArtist = header?.straplineTextOne?.runs?.map((r: any) => r.text).join('').trim();
          const headerArtist = strapArtist || subtitleParts.find((p: string) => p !== yearToken) || '';

          const shelves = collectObjectsByKey(data, 'musicShelfRenderer');
          const tracks: any[] = [];
          const seenVids = new Set<string>();

          for (const shelf of shelves) {
            for (const item of shelf.contents || []) {
              const flex = item.musicResponsiveListItemRenderer;
              if (!flex) continue;
              const videoId = flex.playlistItemData?.videoId
                || flex.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
              const tTitle = flex.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
              if (!videoId || !tTitle || seenVids.has(videoId)) continue;
              seenVids.add(videoId);

              const runs2 = flex.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
              const runs3 = flex.flexColumns?.[2]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
              const clean2 = cleanSubtitleParts(runs2);
              const clean3 = cleanSubtitleParts(runs3);
              const fixedDurRun = (flex.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs || [])
                .map((r: any) => r.text)
                .find((t: string) => YT_DURATION_RE.test((t || '').trim()));
              const subDur = clean2.find((p: string) => YT_DURATION_RE.test(p));
              const duration = parseDurationSec(fixedDurRun || subDur);
              const tArtist = clean2.find((p: string) => p !== subDur && !/^(?:\d+(?:,\d+)?|\d+\s*(?:Mln|[KMB]))\b/i.test(p))
                || headerArtist
                || (browseId.startsWith('UC') ? title : 'Artist');
              const tAlbum = !browseId.startsWith('UC')
                ? (title || 'Album')
                : (clean3[0] || clean2.find((p: string) => p !== subDur && p !== tArtist) || 'Single');
              const thumb = extractYtThumb(flex.thumbnail, videoId) || headerThumb;

              tracks.push({
                id: 'yt-' + videoId,
                title: tTitle,
                artistName: tArtist,
                albumTitle: tAlbum,
                duration,
                trackNumber: tracks.length + 1,
                videoId,
                artworkUrl: thumb
              });
            }
          }

          const carousels = collectObjectsByKey(data, 'musicCarouselShelfRenderer');
          const albums: any[] = [];
          for (const car of carousels) {
            for (const item of car.contents || []) {
              const twoRow = item.musicTwoRowItemRenderer;
              if (!twoRow) continue;
              const bId = twoRow.navigationEndpoint?.browseEndpoint?.browseId;
              if (!bId || !/^(?:MPRE|OLAK|VL)/.test(bId)) continue;
              const aTitle = twoRow.title?.runs?.map((r: any) => r.text).join('').trim();
              if (!aTitle || albums.some((a) => a.title.toLowerCase() === aTitle.toLowerCase())) continue;
              const subParts = cleanSubtitleParts(twoRow.subtitle?.runs || []);
              const aYearStr = subParts.find((p: string) => /^(?:19|20)\d{2}$/.test(p));
              const aThumb = getHighResThumb(twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url);
              albums.push({
                id: 'yt-album-' + bId,
                title: aTitle,
                artistName: title || headerArtist || 'Artist',
                year: aYearStr ? parseInt(aYearStr, 10) : 2024,
                artworkUrl: aThumb
              });
            }
          }

          res.statusCode = 200;
          res.end(JSON.stringify({
            success: true,
            browseId,
            title,
            artistName: headerArtist || title,
            year,
            artworkUrl: headerThumb,
            tracks,
            albums
          }));
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          res.statusCode = 500;
          res.end(JSON.stringify({ success: false, error: message }));
        }
      });
    }
  };
}

// Compatible configuration for Tauri (desktop) and Capacitor (mobile):
// relative base path and fixed port for the local dev server.
export default defineConfig({
  plugins: [react(), ytSearchPlugin(), streamPlugin(), radioPlugin(), connectPlugin()],
  base: './',
  server: {
    port: 5173,
    strictPort: true,
    host: true,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
  },
});
