import type { Plugin } from 'vite';

interface DeviceState {
  track: any | null;
  queue: any[];
  index: number;
  isPlaying: boolean;
  position: number;
  volume: number;
  shuffle: boolean;
  repeat: string;
  at: number;
}

interface ConnectedDevice {
  deviceId: string;
  name: string;
  kind: 'desktop' | 'phone' | 'tablet';
  state: DeviceState | null;
  updatedAt: number;
  res?: any;
}

const devices = new Map<string, ConnectedDevice>();

function getDevicesList() {
  return Array.from(devices.values()).map((d) => ({
    deviceId: d.deviceId,
    name: d.name,
    kind: d.kind,
    state: d.state,
    updatedAt: d.updatedAt,
  }));
}

function broadcastDevices() {
  const list = getDevicesList();
  const payload = `event: devices\ndata: ${JSON.stringify(list)}\n\n`;
  let pruned = false;
  for (const [id, client] of devices.entries()) {
    if (client.res && !client.res.writableEnded) {
      try {
        client.res.write(payload);
      } catch (_) {
        devices.delete(id);
        pruned = true;
      }
    }
  }
  if (pruned) {
    const cleanPayload = `event: devices\ndata: ${JSON.stringify(getDevicesList())}\n\n`;
    for (const client of devices.values()) {
      if (client.res && !client.res.writableEnded) {
        try {
          client.res.write(cleanPayload);
        } catch (_) {}
      }
    }
  }
}

function readJsonBody(req: any, maxBytes = 1024 * 1024): Promise<any> {
  return new Promise((resolve, reject) => {
    let body = '';
    let settled = false;
    req.on('error', (err: any) => {
      if (settled) return;
      settled = true;
      reject({ status: 400, message: err?.message || 'Request stream error' });
    });
    req.on('data', (chunk: any) => {
      if (settled) return;
      body += chunk;
      if (body.length > maxBytes) {
        settled = true;
        req.destroy();
        reject({ status: 413, message: 'Payload too large' });
      }
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        resolve(JSON.parse(body));
      } catch (err: any) {
        reject({ status: 400, message: err?.message || 'Invalid JSON' });
      }
    });
  });
}

export function connectPlugin(): Plugin {
  return {
    name: 'opentune-connect',
    configureServer(server) {
      // 1. SSE Events
      server.middlewares.use('/api/connect/events', (req: any, res: any) => {
        const url = new URL(req.url || '', 'http://localhost');
        const deviceId = url.searchParams.get('deviceId');
        const name = url.searchParams.get('name') || 'Device';
        const kind = (url.searchParams.get('kind') as 'desktop' | 'phone' | 'tablet') || 'desktop';

        if (!deviceId) {
          res.statusCode = 400;
          res.end('Missing deviceId');
          return;
        }

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.flushHeaders?.();

        const existing = devices.get(deviceId);
        if (existing?.res && existing.res !== res && !existing.res.writableEnded) {
          try {
            existing.res.end();
          } catch (_) {}
        }
        const device: ConnectedDevice = {
          deviceId,
          name,
          kind,
          state: existing?.state || null,
          updatedAt: Date.now(),
          res,
        };
        devices.set(deviceId, device);

        // Send device list immediately to newcomer and all connected clients
        broadcastDevices();

        let cleaned = false;
        // Heartbeat every 15 seconds
        const pingInterval = setInterval(() => {
          if (res.writableEnded) {
            cleanupConn();
            return;
          }
          try {
            res.write(': ping\n\n');
          } catch (_) {
            cleanupConn();
          }
        }, 15000);

        const cleanupConn = () => {
          if (cleaned) return;
          cleaned = true;
          clearInterval(pingInterval);
          const current = devices.get(deviceId);
          if (current && current.res === res) {
            devices.delete(deviceId);
            broadcastDevices();
          }
        };

        req.once('close', cleanupConn);
        res.once('close', cleanupConn);
      });

      // 2. Device state update
      server.middlewares.use('/api/connect/state', async (req: any, res: any) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const data = await readJsonBody(req);
          const { deviceId, state } = data || {};
          if (deviceId && devices.has(deviceId)) {
            const d = devices.get(deviceId)!;
            d.state = state;
            d.updatedAt = Date.now();
            broadcastDevices();
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ success: true }));
        } catch (err: any) {
          res.statusCode = err?.status || 400;
          res.end(JSON.stringify({ error: err?.message || 'Invalid JSON' }));
        }
      });

      // 3. Send command to a specific target device
      server.middlewares.use('/api/connect/command', async (req: any, res: any) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const { from, to, command } = (await readJsonBody(req)) || {};
          if (typeof to !== 'string' || !to.trim() || !command || typeof command !== 'object') {
            res.statusCode = 400;
            res.end(JSON.stringify({ success: false, error: 'Missing target device or command' }));
            return;
          }
          const target = devices.get(to);
          if (!target || !target.res || target.res.writableEnded) {
            res.statusCode = 404;
            res.end(JSON.stringify({ success: false, error: 'Device offline' }));
            return;
          }

          const payload = `event: command\ndata: ${JSON.stringify({ from, command })}\n\n`;
          try {
            target.res.write(payload);
          } catch (_) {
            devices.delete(to);
            broadcastDevices();
            res.statusCode = 404;
            res.end(JSON.stringify({ success: false, error: 'Device offline' }));
            return;
          }

          res.statusCode = 200;
          res.end(JSON.stringify({ success: true }));
        } catch (err: any) {
          res.statusCode = err?.status || 400;
          res.end(JSON.stringify({ error: err?.message || 'Invalid JSON' }));
        }
      });
    },
  };
}
