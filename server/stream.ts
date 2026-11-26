/**
 * Same-origin audio proxy for OpenTune.
 *
 * Why this exists: the embedded YouTube IFrame player is cross-origin, so the browser
 * does not let the Web Audio API analyze or process its audio (EQ, crossfade, vocal
 * attenuation, normalization). Here we resolve the direct audio stream URL with yt-dlp
 * and proxy it from the same origin with full HTTP Range support (required for seeking
 * and Safari/iOS).
 *
 * Endpoints:
 *   GET /api/stream/resolve/:videoId  -> { ok, mime } (pre-warming for gapless playback)
 *   GET /api/stream/:videoId          -> audio stream (m4a/AAC preferred for iOS compatibility)
 *   GET /api/stream-url?u=<url>       -> proxy for iTunes previews (Apple domains only)
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { Plugin } from 'vite';

interface Resolved {
  url: string;
  mime: string;
  expiresAt: number;
}

const cache = new Map<string, Resolved>();
const inflight = new Map<string, Promise<Resolved>>();
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function ytDlpPath(): string {
  const root = process.cwd();
  const candidates =
    process.platform === 'win32'
      ? [path.join(root, '.venv', 'Scripts', 'yt-dlp.exe')]
      : [path.join(root, '.venv', 'bin', 'yt-dlp')];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'yt-dlp'; // expected on system PATH
}

function runYtDlp(videoId: string): Promise<Resolved> {
  return new Promise((resolve, reject) => {
    execFile(
      ytDlpPath(),
      [
        '-f',
        'bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio',
        '-g',
        '--no-warnings',
        '--no-playlist',
        `https://music.youtube.com/watch?v=${videoId}`,
      ],
      { timeout: 25000, windowsHide: true },
      (err, stdout) => {
        if (err) return reject(err);
        const url = stdout.split(/\r?\n/).find((l) => l.startsWith('http'));
        if (!url) return reject(new Error('No audio URL found'));
        let expiresAt = Date.now() + 4 * 3600_000;
        let mime = 'audio/mp4';
        try {
          const u = new URL(url);
          const exp = Number(u.searchParams.get('expire'));
          if (exp) expiresAt = exp * 1000 - 10 * 60_000; // 10-minute safety margin
          const m = u.searchParams.get('mime');
          if (m) mime = m;
        } catch (_) {}
        resolve({ url, mime, expiresAt });
      },
    );
  });
}

export function resolveAudio(videoId: string, force = false): Promise<Resolved> {
  if (force) cache.delete(videoId);
  const hit = cache.get(videoId);
  if (!force && hit && hit.expiresAt > Date.now()) {
    cache.delete(videoId);
    cache.set(videoId, hit);
    return Promise.resolve(hit);
  }
  const pending = inflight.get(videoId);
  if (pending) return pending;
  const p = runYtDlp(videoId)
    .then((r) => {
      cache.delete(videoId);
      cache.set(videoId, r);
      // Limit LRU cache to ~300 entries
      if (cache.size > 300) cache.delete(cache.keys().next().value as string);
      return r;
    })
    .finally(() => inflight.delete(videoId));
  inflight.set(videoId, p);
  return p;
}

function setStreamCors(res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
}

async function pipeUpstream(req: any, res: any, url: string, fallbackMime?: string): Promise<number> {
  const controller = new AbortController();
  let nodeStream: Readable | null = null;
  const cleanupOnAbort = () => {
    if (!res.writableFinished) {
      controller.abort();
      if (nodeStream && !nodeStream.destroyed) {
        nodeStream.destroy();
      }
    }
  };
  const detachAbort = () => {
    res.off('close', cleanupOnAbort);
    res.off('finish', detachAbort);
  };
  res.once('close', cleanupOnAbort);

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    };
    if (req.headers.range) headers.Range = req.headers.range;

    const method = req.method === 'HEAD' ? 'HEAD' : 'GET';
    const headerTimer = setTimeout(() => controller.abort(), 15000);
    let up: Response;
    try {
      up = await fetch(url, { method, headers, signal: controller.signal });
    } finally {
      clearTimeout(headerTimer);
    }

    if (!up.ok && up.status !== 206) {
      detachAbort();
      if (up.status === 416) {
        const cr = up.headers.get('content-range');
        if (cr && !res.headersSent) res.setHeader('Content-Range', cr);
      }
      try {
        await up.body?.cancel();
      } catch (_) {}
      return up.status;
    }

    res.statusCode = up.status;
    const pass = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag'];
    for (const h of pass) {
      const v = up.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    if (!up.headers.get('content-type') && fallbackMime) res.setHeader('Content-Type', fallbackMime);
    if (!up.headers.get('accept-ranges')) res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    res.once('finish', detachAbort);
    if (method === 'HEAD' || !up.body) {
      try {
        await up.body?.cancel();
      } catch (_) {}
      res.end();
      return up.status;
    }
    nodeStream = Readable.fromWeb(up.body as any);
    nodeStream.on('error', () => {
      detachAbort();
      try {
        if (!res.writableEnded) res.end();
      } catch (_) {}
    });
    nodeStream.pipe(res);
    return up.status;
  } catch (err) {
    detachAbort();
    throw err;
  }
}

const ALLOWED_PREVIEW_HOSTS = [/\.apple\.com$/i, /\.mzstatic\.com$/i];

export function streamPlugin(): Plugin {
  return {
    name: 'opentune-audio-stream',
    configureServer(server) {
      // Proxy for iTunes preview URLs (cross-origin without CORS breaks Web Audio output)
      server.middlewares.use('/api/stream-url', async (req: any, res: any) => {
        setStreamCors(res);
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
        try {
          const u = new URL(req.url || '', 'http://localhost').searchParams.get('u') || '';
          if (!u) {
            res.statusCode = 400;
            res.end('Missing parameter u');
            return;
          }
          let target: URL;
          try {
            target = new URL(u);
          } catch (_) {
            res.statusCode = 400;
            res.end('Invalid URL');
            return;
          }
          if (target.protocol !== 'https:' || !ALLOWED_PREVIEW_HOSTS.some((re) => re.test(target.hostname))) {
            res.statusCode = 400;
            res.end('Host not allowed');
            return;
          }
          const status = await pipeUpstream(req, res, target.toString(), 'audio/mp4');
          if (status >= 400 && !res.headersSent) {
            res.statusCode = status;
            res.end();
          }
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
          if (!res.headersSent) {
            res.statusCode = 502;
            res.end();
          }
        }
      });

      server.middlewares.use('/api/stream', async (req: any, res: any) => {
        setStreamCors(res);
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        const parts = (req.url || '').split('?')[0].split('/').filter(Boolean);
        const isResolve = parts[0] === 'resolve';
        const videoId = isResolve ? parts[1] : parts[0];

        if (isResolve && req.method !== 'GET') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
          return;
        }
        if (!isResolve && req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
          return;
        }

        if (!videoId || !VIDEO_ID_RE.test(videoId)) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Invalid videoId' }));
          return;
        }

        if (isResolve) {
          res.setHeader('Content-Type', 'application/json');
          try {
            const r = await resolveAudio(videoId);
            res.end(JSON.stringify({ ok: true, mime: r.mime }));
          } catch (err: any) {
            res.statusCode = 502;
            res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
          }
          return;
        }

        try {
          let r = await resolveAudio(videoId);
          let status = await pipeUpstream(req, res, r.url, r.mime);
          // Stream URL expired or rejected: re-resolve once
          if (status === 403 || status === 410 || status === 404) {
            r = await resolveAudio(videoId, true);
            status = await pipeUpstream(req, res, r.url, r.mime);
          }
          if (status === 416 && !res.headersSent) {
            res.statusCode = 416;
            res.end();
          } else if (status >= 400 && !res.headersSent) {
            res.statusCode = 502;
            res.end();
          }
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
          if (!res.headersSent) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
          }
        }
      });
    },
  };
}
