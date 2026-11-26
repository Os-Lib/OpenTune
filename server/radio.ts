/**
 * Radio / Autoplay: related tracks from YouTube Music ("next" endpoint with RDAMVM playlist).
 *
 *   GET /api/radio?videoId=<id>&limit=25
 *   -> { success, tracks: [{ id, title, artistName, albumTitle, duration, videoId, artworkUrl }] }
 *
 * Excludes the seed track from the returned results.
 */
import type { Plugin } from 'vite';

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function parseDurationSec(str?: string): number {
  if (!str) return 180;
  const p = str.trim().split(':').map(Number);
  if (p.some(isNaN)) return 180;
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return 180;
}

function hiRes(url?: string): string | undefined {
  if (!url) return undefined;
  return url
    .replace(/=w\d+-h\d+(-[a-z0-9-]+)?$/i, '=w544-h544-l90-rj')
    .replace(/=s\d+/, '=s544')
    .replace(/(hq|mq|sd)default\.jpg.*/, 'hqdefault.jpg');
}

const isStatRun = (t: string) =>
  /^\d[\d.,\s]*(?:[kmb]|mln|mld)\b|\b(?:visualizz\w*|views|plays|mi piace|likes|ascolti|riproduzioni)\b/i.test(t.trim());

export async function fetchRadio(videoId: string, limit = 25) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let r: Response;
  try {
    r = await fetch('https://music.youtube.com/youtubei/v1/next', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify({
        context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20240101.01.00', hl: 'en', gl: 'US' } },
        videoId,
        playlistId: `RDAMVM${videoId}`,
        isAudioOnly: true,
      }),
    });
  } finally {
    clearTimeout(timeout);
  }
  if (!r.ok) throw new Error(`YT next ${r.status}`);
  const d: any = await r.json();
  const items: any[] =
    d.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs?.[0]
      ?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents || [];

  const seen = new Set<string>([videoId]);
  const tracks: any[] = [];
  for (const it of items) {
    const v = it.playlistPanelVideoRenderer;
    if (!v?.videoId || seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    const title = v.title?.runs?.[0]?.text;
    if (!title) continue;
    const runs: string[] = (v.longBylineText?.runs || []).map((x: any) => String(x.text));
    const parts = runs.join('').split(' • ').map((s) => s.trim()).filter(Boolean);
    const artistName = parts[0] || 'Artist';
    const albumCandidate = parts[1] && !isStatRun(parts[1]) ? parts[1] : undefined;
    tracks.push({
      id: 'yt-' + v.videoId,
      title,
      artistName,
      albumTitle: albumCandidate || title,
      duration: parseDurationSec(v.lengthText?.runs?.[0]?.text),
      videoId: v.videoId,
      artworkUrl: hiRes(v.thumbnail?.thumbnails?.slice(-1)[0]?.url) || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
    });
    if (tracks.length >= limit) break;
  }
  return tracks;
}

export function radioPlugin(): Plugin {
  return {
    name: 'opentune-radio',
    configureServer(server) {
      server.middlewares.use('/api/radio', async (req: any, res: any) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ success: false, error: 'Method not allowed' }));
          return;
        }
        try {
          const url = new URL(req.url || '', 'http://localhost');
          const videoId = url.searchParams.get('videoId') || '';
          const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit')) || 25));
          if (!VIDEO_ID_RE.test(videoId)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ success: false, error: 'Invalid videoId' }));
            return;
          }
          const tracks = await fetchRadio(videoId, limit);
          res.end(JSON.stringify({ success: true, tracks }));
        } catch (err: any) {
          res.statusCode = 502;
          res.end(JSON.stringify({ success: false, error: String(err?.message || err), tracks: [] }));
        }
      });
    },
  };
}
