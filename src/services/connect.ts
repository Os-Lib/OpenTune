import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { usePlayer } from '../store/player';
import { registerTrack } from '../data/catalog';
import type { Track } from '../types';

function registerReceivedTracks(queue?: Track[]) {
  if (!Array.isArray(queue)) return;
  for (const t of queue) {
    if (t && typeof t.id === 'string') registerTrack(t);
  }
}

export interface RemoteDevice {
  deviceId: string;
  name: string;
  kind: 'desktop' | 'phone' | 'tablet';
  state: {
    track: Track | null;
    queue: Track[];
    index: number;
    isPlaying: boolean;
    position: number;
    volume: number;
    shuffle: boolean;
    repeat: string;
    at: number;
  } | null;
  updatedAt: number;
}

interface ConnectStore {
  deviceId: string;
  deviceName: string;
  deviceKind: 'desktop' | 'phone' | 'tablet';
  devices: RemoteDevice[];
  connected: boolean;
  controllingDeviceId: string | null;

  setDeviceName: (name: string) => void;
  controlDevice: (deviceId: string) => void;
  stopControlling: () => void;
  transferHere: (fromDeviceId: string) => void;
  sendToDevice: (toDeviceId: string) => void;
}

function detectDevice(): { name: string; kind: 'desktop' | 'phone' | 'tablet' } {
  if (typeof navigator === 'undefined') return { name: 'PC', kind: 'desktop' };
  const ua = navigator.userAgent;
  if (/iPad/i.test(ua)) return { name: 'iPad', kind: 'tablet' };
  if (/iPhone/i.test(ua)) return { name: 'iPhone', kind: 'phone' };
  if (/Android/i.test(ua)) {
    return /Mobile/i.test(ua) ? { name: 'Android Phone', kind: 'phone' } : { name: 'Android Tablet', kind: 'tablet' };
  }
  if (/Macintosh/i.test(ua)) return { name: 'Mac', kind: 'desktop' };
  if (/Windows/i.test(ua)) return { name: 'Windows PC', kind: 'desktop' };
  if (/Linux/i.test(ua)) return { name: 'Linux', kind: 'desktop' };
  return { name: 'Browser', kind: 'desktop' };
}

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'node';
  let id = localStorage.getItem('opentune-device-id');
  if (!id) {
    id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'dev-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem('opentune-device-id', id);
  }
  return id;
}

const detected = detectDevice();
const initialDeviceId = getOrCreateDeviceId();
const initialName = (typeof window !== 'undefined' && localStorage.getItem('opentune-device-name')) || detected.name;

export const useConnectStore = create<ConnectStore>((set, get) => ({
  deviceId: initialDeviceId,
  deviceName: initialName,
  deviceKind: detected.kind,
  devices: [],
  connected: false,
  controllingDeviceId: null,

  setDeviceName: (name: string) => {
    const trimmed = name.trim() || detected.name;
    if (typeof window !== 'undefined') {
      localStorage.setItem('opentune-device-name', trimmed);
    }
    set({ deviceName: trimmed });
  },

  controlDevice: (deviceId: string) => {
    if (deviceId === get().deviceId) {
      get().stopControlling();
      return;
    }
    set({ controllingDeviceId: deviceId });
    usePlayer.setState({ remoteControlling: true, isPlaying: false });
  },

  stopControlling: () => {
    set({ controllingDeviceId: null });
    usePlayer.setState({ remoteControlling: false });
  },

  transferHere: async (fromDeviceId: string) => {
    const fromDev = get().devices.find((d) => d.deviceId === fromDeviceId);
    if (!fromDev?.state) return;
    const { queue, index, position, isPlaying } = fromDev.state;

    // Stop the other device
    try {
      await fetch('/api/connect/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: get().deviceId,
          to: fromDeviceId,
          command: { type: 'pause' },
        }),
      });
    } catch (_) {}

    get().stopControlling();
    registerReceivedTracks(queue);
    const safeQueue = Array.isArray(queue) ? queue : [];
    const safeIndex = safeQueue.length > 0 ? Math.max(0, Math.min(index || 0, safeQueue.length - 1)) : 0;
    const rawPos = Number.isFinite(position) && position >= 0 ? position : 0;
    const curDur = safeQueue[safeIndex]?.duration > 0 ? safeQueue[safeIndex].duration : Infinity;
    const safePos = Math.min(
      curDur,
      isPlaying && fromDev.state.at ? rawPos + Math.max(0, (Date.now() - fromDev.state.at) / 1000) : rawPos,
    );
    const rep = fromDev.state.repeat;
    usePlayer.setState({
      queue: safeQueue,
      originalQueue: safeQueue,
      index: safeIndex,
      position: safePos,
      seekTarget: safePos,
      isPlaying: isPlaying ?? true,
      shuffle: Boolean(fromDev.state.shuffle),
      repeat: rep === 'all' || rep === 'one' ? rep : 'off',
      abLoopStart: null,
      abLoopEnd: null,
      remoteControlling: false,
    });
  },

  sendToDevice: async (toDeviceId: string) => {
    const p = usePlayer.getState();
    const curTrack = p.queue[p.index];
    if (!curTrack) return;

    // Strip lyrics from synced tracks to keep payload compact
    const strippedQueue = p.queue.map(({ lyrics, ...rest }) => rest);

    try {
      await fetch('/api/connect/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: get().deviceId,
          to: toDeviceId,
          command: {
            type: 'takeover',
            state: {
              queue: strippedQueue,
              index: p.index,
              position: p.position,
              isPlaying: p.isPlaying,
            },
          },
        }),
      });
      // Pause locally and switch to remote control mode for the target device
      usePlayer.setState({ isPlaying: false });
      get().controlDevice(toDeviceId);
    } catch (_) {}
  },
}));

let applyingRemote = false;
let applyingRemoteTimer: ReturnType<typeof setTimeout> | null = null;

function applyRemotePatch(patch: Partial<ReturnType<typeof usePlayer.getState>>) {
  applyingRemote = true;
  if (applyingRemoteTimer) clearTimeout(applyingRemoteTimer);
  try {
    usePlayer.setState(patch as any);
  } finally {
    applyingRemoteTimer = setTimeout(() => {
      applyingRemote = false;
      applyingRemoteTimer = null;
    }, 150);
  }
}

/**
 * Primary hook for OpenTune Connect: syncs playback state in real time via SSE.
 */
export function useConnect() {
  const { deviceId, deviceName, deviceKind, controllingDeviceId, devices } = useConnectStore();
  const controllingRef = useRef(controllingDeviceId);
  controllingRef.current = controllingDeviceId;

  // 1. SSE connection for real-time events
  useEffect(() => {
    const url = `/api/connect/events?deviceId=${encodeURIComponent(deviceId)}&name=${encodeURIComponent(deviceName)}&kind=${encodeURIComponent(deviceKind)}`;
    const es = new EventSource(url);

    es.onopen = () => {
      useConnectStore.setState({ connected: true });
    };

    es.onerror = () => {
      useConnectStore.setState({ connected: false });
    };

    es.addEventListener('devices', (ev: MessageEvent) => {
      try {
        const list = JSON.parse(ev.data) as RemoteDevice[];
        useConnectStore.setState({ devices: list });

        // Release control if the remote target device went offline
        const curControlling = controllingRef.current;
        if (curControlling && !list.some((d) => d.deviceId === curControlling)) {
          useConnectStore.getState().stopControlling();
        }
      } catch (_) {}
    });

    es.addEventListener('command', (ev: MessageEvent) => {
      try {
        const { command } = JSON.parse(ev.data);
        if (!command) return;

        if (command.type === 'pause') {
          usePlayer.setState({ isPlaying: false });
        } else if (command.type === 'takeover' && command.state) {
          registerReceivedTracks(command.state.queue);
          const safeQueue = Array.isArray(command.state.queue) ? command.state.queue : [];
          const safeIndex = safeQueue.length > 0 ? Math.max(0, Math.min(command.state.index || 0, safeQueue.length - 1)) : 0;
          const safePos = Number.isFinite(command.state.position) && command.state.position >= 0 ? command.state.position : 0;
          usePlayer.setState({
            queue: safeQueue,
            originalQueue: safeQueue,
            index: safeIndex,
            position: safePos,
            seekTarget: safePos,
            isPlaying: command.state.isPlaying ?? true,
            abLoopStart: null,
            abLoopEnd: null,
            remoteControlling: false,
          });
        } else if (command.type === 'setState' && command.patch) {
          if (Array.isArray(command.patch.queue)) registerReceivedTracks(command.patch.queue);
          applyRemotePatch(command.patch);
        }
      } catch (_) {}
    });

    return () => {
      es.close();
      useConnectStore.setState({ connected: false });
    };
  }, [deviceId, deviceName, deviceKind]);

  // 2. Publish local state (only when NOT controlling another device)
  useEffect(() => {
    if (controllingDeviceId) return;

    let timeout: any = null;

    const pushState = () => {
      const p = usePlayer.getState();
      const cur = p.queue[p.index] || null;
      const strippedTrack = cur ? { ...cur, lyrics: undefined } : null;
      const strippedQueue = p.queue.map(({ lyrics, ...rest }) => rest);

      const state = {
        track: strippedTrack,
        queue: strippedQueue,
        index: p.index,
        isPlaying: p.isPlaying,
        position: p.position,
        volume: p.volume,
        shuffle: p.shuffle,
        repeat: p.repeat,
        at: Date.now(),
      };

      fetch('/api/connect/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, state }),
      }).catch(() => {});
    };

    const unsub = usePlayer.subscribe(() => {
      if (controllingRef.current || applyingRemote) return;
      clearTimeout(timeout);
      timeout = setTimeout(pushState, 300);
    });

    // Send playback state heartbeat every 2.5s while playing
    const heartInterval = setInterval(() => {
      if (!controllingRef.current && usePlayer.getState().isPlaying) {
        pushState();
      }
    }, 2500);

    pushState();

    return () => {
      unsub();
      clearTimeout(timeout);
      clearInterval(heartInterval);
    };
  }, [deviceId, controllingDeviceId]);

  // 3. Remote control mode (when controllingDeviceId is active)
  useEffect(() => {
    if (!controllingDeviceId) return;

    let lastVolumeSent = 0;
    let volumeTimer: ReturnType<typeof setTimeout> | null = null;

    const sendCommandPatch = (patch: any) => {
      fetch('/api/connect/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: deviceId,
          to: controllingDeviceId,
          command: { type: 'setState', patch },
        }),
      }).catch(() => {});
    };

    // A. Intercept local actions and forward them to the controlled device
    const unsub = usePlayer.subscribe((curr, prev) => {
      if (applyingRemote) return;

      const patch: any = {};
      let hasCritical = false;
      if (curr.isPlaying !== prev.isPlaying) {
        patch.isPlaying = curr.isPlaying;
        hasCritical = true;
      }
      if (curr.index !== prev.index) {
        patch.index = curr.index;
        patch.position = 0;
        hasCritical = true;
      }
      if (curr.queue !== prev.queue) {
        patch.queue = curr.queue.map(({ lyrics, ...rest }) => rest);
        hasCritical = true;
      }
      if (curr.seekTarget !== null && curr.seekTarget !== prev.seekTarget) {
        patch.seekTarget = curr.seekTarget;
        patch.position = curr.seekTarget;
        hasCritical = true;
        queueMicrotask(() => {
          if (usePlayer.getState().seekTarget === curr.seekTarget) {
            usePlayer.setState({ seekTarget: null });
          }
        });
      }
      if (curr.shuffle !== prev.shuffle) {
        patch.shuffle = curr.shuffle;
        hasCritical = true;
      }
      if (curr.repeat !== prev.repeat) {
        patch.repeat = curr.repeat;
        hasCritical = true;
      }
      if (curr.volume !== prev.volume) {
        patch.volume = curr.volume;
      }

      if (Object.keys(patch).length === 0) return;

      if (hasCritical) {
        if (volumeTimer) {
          clearTimeout(volumeTimer);
          volumeTimer = null;
        }
        lastVolumeSent = Date.now();
        sendCommandPatch(patch);
        return;
      }

      // Volume-only update (slider drag): throttle to 80ms while preserving latest value
      const now = Date.now();
      if (now - lastVolumeSent >= 80) {
        lastVolumeSent = now;
        sendCommandPatch(patch);
      } else {
        if (volumeTimer) clearTimeout(volumeTimer);
        volumeTimer = setTimeout(() => {
          volumeTimer = null;
          lastVolumeSent = Date.now();
          sendCommandPatch({ volume: usePlayer.getState().volume });
        }, 80);
      }
    });

    // B. Smoothly interpolate estimated playback position while in remote mode
    const posTimer = setInterval(() => {
      const targetDev = useConnectStore.getState().devices.find((d) => d.deviceId === controllingDeviceId);
      if (targetDev?.state?.isPlaying) {
        const elapsed = Math.max(0, (Date.now() - targetDev.state.at) / 1000);
        const rQueue = Array.isArray(targetDev.state.queue) ? targetDev.state.queue : [];
        const rIdx = rQueue.length > 0 ? Math.max(0, Math.min(targetDev.state.index || 0, rQueue.length - 1)) : 0;
        const rTrack = rQueue[rIdx] || targetDev.state.track;
        const maxDur = rTrack?.duration && rTrack.duration > 0 ? rTrack.duration : Infinity;
        const estPos = Math.min(maxDur, (targetDev.state.position || 0) + elapsed);
        applyRemotePatch({ position: estPos });
      }
    }, 500);

    return () => {
      unsub();
      clearInterval(posTimer);
      if (volumeTimer) clearTimeout(volumeTimer);
    };
  }, [deviceId, controllingDeviceId]);

  // 4. Mirror controlled device state updates locally
  useEffect(() => {
    if (!controllingDeviceId) return;
    const targetDev = useConnectStore.getState().devices.find((d) => d.deviceId === controllingDeviceId);
    if (!targetDev?.state) return;

    const remoteQueue = Array.isArray(targetDev.state.queue) ? targetDev.state.queue : [];
    const remoteIndex = remoteQueue.length > 0
      ? Math.max(0, Math.min(targetDev.state.index || 0, remoteQueue.length - 1))
      : 0;
    const remoteTrack = remoteQueue[remoteIndex] || targetDev.state.track;
    const maxDur = remoteTrack?.duration && remoteTrack.duration > 0 ? remoteTrack.duration : Infinity;
    const rawPos = Number.isFinite(targetDev.state.position) && targetDev.state.position >= 0 ? targetDev.state.position : 0;
    const estPos = Math.min(
      maxDur,
      targetDev.state.isPlaying ? rawPos + Math.max(0, (Date.now() - targetDev.state.at) / 1000) : rawPos,
    );

    registerReceivedTracks(remoteQueue);
    applyRemotePatch({
      queue: remoteQueue,
      index: remoteIndex,
      position: estPos,
      isPlaying: targetDev.state.isPlaying,
      volume: targetDev.state.volume,
      shuffle: targetDev.state.shuffle,
      repeat: (targetDev.state.repeat as any) || 'off',
      remoteControlling: true,
    });
  }, [controllingDeviceId, devices]);
}
