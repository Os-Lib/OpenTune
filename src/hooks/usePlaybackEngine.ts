import { useEffect } from 'react';
import { usePlayer } from '../store/player';
import { useAudioSettings } from '../store/audioSettings';

/**
 * System input integration:
 * - Desktop keyboard shortcuts (Space for play/pause, Ctrl+Arrows to skip, Esc)
 * - Media Session API for OS multimedia controls (media keys, headphones, lock screen)
 */
export function usePlaybackEngine() {
  // Media Session API: OS / lock screen hardware media controls.

  const track = usePlayer((s) => s.queue[s.index]);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const trackKey = track?.id;
  const trackTitle = track?.title;
  const trackArtist = track?.artistName;
  const trackAlbum = track?.albumTitle;
  const trackArtwork = track?.artwork.image;

  // Sync playback state for lock screen controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = !trackKey ? 'none' : isPlaying ? 'playing' : 'paused';
  }, [isPlaying, trackKey]);

  // Track metadata and remote transport handlers (headphones, media keys, lock screen)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    if (!trackKey || !trackTitle) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    const artworkSources = trackArtwork
      ? [
          { src: trackArtwork, sizes: '96x96', type: 'image/jpeg' },
          { src: trackArtwork, sizes: '256x256', type: 'image/jpeg' },
          { src: trackArtwork, sizes: '512x512', type: 'image/jpeg' },
        ]
      : [];

    navigator.mediaSession.metadata = new MediaMetadata({
      title: trackTitle,
      artist: trackArtist || '',
      album: trackAlbum || '',
      artwork: artworkSources,
    });

    const p = usePlayer.getState;
    navigator.mediaSession.setActionHandler('play', () => {
      if (!p().isPlaying && p().queue.length > 0) {
        usePlayer.setState({ isPlaying: true });
      }
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      if (p().isPlaying) {
        usePlayer.setState({ isPlaying: false });
      }
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => p().next());
    navigator.mediaSession.setActionHandler('previoustrack', () => p().previous());

    try {
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime != null) {
          p().seek(details.seekTime);
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset || 10;
        p().seek(p().position - offset);
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset || 10;
        p().seek(p().position + offset);
      });
    } catch (_) {}
  }, [trackKey, trackTitle, trackArtist, trackAlbum, trackArtwork]);

  // Sync OS playback position bar (updates per second without triggering app-wide re-renders)
  useEffect(() => {
    let lastSec = -1;
    const unsub = usePlayer.subscribe((state) => {
      if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
      const curTrack = state.queue[state.index];
      if (!curTrack?.duration) return;
      const sec = Math.floor(state.position);
      if (sec !== lastSec) {
        lastSec = sec;
        const rate = useAudioSettings.getState().playbackRate || 1;
        try {
          navigator.mediaSession.setPositionState({
            duration: curTrack.duration,
            playbackRate: state.isPlaying ? rate : 0,
            position: Math.max(0, Math.min(state.position, curTrack.duration)),
          });
        } catch (_) {}
      }
    });
    return unsub;
  }, []);
}
