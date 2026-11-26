import { useEffect, useRef } from 'react';
import { usePlayer } from '../store/player';
import { useAudioSettings, EQ_BANDS } from '../store/audioSettings';
import { resolveYouTubeCandidates } from '../services/youtube';
import { fetchLyrics } from '../services/lyrics';

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

let sharedAnalyserNode: AnalyserNode | null = null;
export function getAudioAnalyser(): AnalyserNode | null {
  return sharedAnalyserNode;
}

/**
 * High-fidelity OpenTune audio engine:
 * - Native HTML5 Audio stream via /api/stream/:videoId
 * - Web Audio API pipeline:
 *     [Audio Source]
 *       -> [Vocal Isolation / Karaoke Mode]
 *       -> [10-Band Parametric Equalizer]
 *       -> [Volume Normalization (DynamicsCompressor)]
 *       -> [Master Gain (Volume & Crossfade)]
 *       -> [Speakers / Headphones Output]
 * - Background gapless pre-resolution for instant track transitions
 * - Configurable crossfade between tracks
 * - Transparent YouTube IFrame fallback if the native stream fails
 * - Automatic synced lyrics fetching from LRCLIB
 */
export function AudioEngine() {
  const currentTrack = usePlayer((s) => s.queue[s.index]);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const volume = usePlayer((s) => s.volume);
  const seekTarget = usePlayer((s) => s.seekTarget);
  const remoteControlling = usePlayer((s) => s.remoteControlling);
  const sleepEndAt = usePlayer((s) => s.sleepEndAt);
  const playbackRate = useAudioSettings((s) => s.playbackRate);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const vocalGainLRef = useRef<GainNode | null>(null);
  const vocalGainRRef = useRef<GainNode | null>(null);

  // Fallback YouTube IFrame
  const ytPlayerRef = useRef<any>(null);
  const ytReadyRef = useRef<boolean>(false);
  const usingYtFallbackRef = useRef<boolean>(false);
  const activeVideoIdRef = useRef<string | null>(null);
  const candidatesRef = useRef<string[]>([]);
  const candidateIdxRef = useRef<number>(0);
  const pendingSeekRef = useRef<number | null>(null);
  const pendingYtFallbackRef = useRef<{ vid: string; startSec: number; autoplay: boolean } | null>(null);
  const lastAbJumpRef = useRef<number>(0);
  const audioLoadingRef = useRef<boolean>(false);

  // 1. Initialize the Web Audio API chain
  const initWebAudio = () => {
    if (audioCtxRef.current || !audioElRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaElementSource(audioElRef.current);
      sourceNodeRef.current = source;

      // A. Vocal Remover / Apple Music Sing Node
      // Cancellazione vocale centrale tramite sottrazione canali stereo
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      const gainLL = ctx.createGain();
      const gainRR = ctx.createGain();
      const gainLR = ctx.createGain();
      const gainRL = ctx.createGain();

      const audioSettings = useAudioSettings.getState();
      const initialVocalAmount = audioSettings.vocalRemover ? -audioSettings.vocalAmount : 0;

      gainLL.gain.value = 1;
      gainRR.gain.value = 1;
      gainLR.gain.value = initialVocalAmount;
      gainRL.gain.value = initialVocalAmount;

      vocalGainLRef.current = gainLR;
      vocalGainRRef.current = gainRL;

      source.connect(splitter);
      // Canale Sinistro: L - (vocalAmount * R)
      splitter.connect(gainLL, 0);
      splitter.connect(gainLR, 1);
      gainLL.connect(merger, 0, 0);
      gainLR.connect(merger, 0, 0);

      // Canale Destro: R - (vocalAmount * L)
      splitter.connect(gainRR, 1);
      splitter.connect(gainRL, 0);
      gainRR.connect(merger, 0, 1);
      gainRL.connect(merger, 0, 1);

      // B. 10 Bande Equalizzatore Parametrico
      const eqNodes: BiquadFilterNode[] = [];
      const gains = useAudioSettings.getState().eqGains;
      const eqOn = useAudioSettings.getState().eqEnabled;

      let lastNode: AudioNode = merger;

      EQ_BANDS.forEach((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        if (idx === 0) {
          filter.type = 'lowshelf';
        } else if (idx === EQ_BANDS.length - 1) {
          filter.type = 'highshelf';
        } else {
          filter.type = 'peaking';
          filter.Q.value = 1.4;
        }
        filter.frequency.value = freq;
        filter.gain.value = eqOn ? gains[idx] || 0 : 0;

        lastNode.connect(filter);
        lastNode = filter;
        eqNodes.push(filter);
      });
      eqFiltersRef.current = eqNodes;

      // C. Volume normalization (DynamicsCompressor)
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 30;
      compressor.ratio.value = audioSettings.normalize ? 12 : 1;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.25;
      compressorRef.current = compressor;

      lastNode.connect(compressor);
      lastNode = compressor;

      // D. Master Gain (Volume & Crossfade) & Analyser
      const masterGain = ctx.createGain();
      masterGain.gain.value = usePlayer.getState().volume;
      gainNodeRef.current = masterGain;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;
      sharedAnalyserNode = analyser;

      lastNode.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);
    } catch (err) {
      console.warn('Web Audio initialization failed, using direct audio:', err);
    }
  };

  // 2. React to audio DSP settings (EQ, Normalization, Vocal Isolation)
  useEffect(() => {
    const unsub = useAudioSettings.subscribe((state) => {
      // Aggiorna bande EQ
      if (eqFiltersRef.current.length === 10) {
        eqFiltersRef.current.forEach((filter, idx) => {
          const targetGain = state.eqEnabled ? state.eqGains[idx] || 0 : 0;
          filter.gain.setTargetAtTime(targetGain, audioCtxRef.current?.currentTime || 0, 0.05);
        });
      }

      // Aggiorna Vocal Remover (Karaoke)
      if (vocalGainLRef.current && vocalGainRRef.current) {
        const amount = state.vocalRemover ? -state.vocalAmount : 0;
        vocalGainLRef.current.gain.setTargetAtTime(amount, audioCtxRef.current?.currentTime || 0, 0.05);
        vocalGainRRef.current.gain.setTargetAtTime(amount, audioCtxRef.current?.currentTime || 0, 0.05);
      }

      // Aggiorna Normalizzazione
      if (compressorRef.current) {
        compressorRef.current.ratio.setTargetAtTime(
          state.normalize ? 12 : 1,
          audioCtxRef.current?.currentTime || 0,
          0.05
        );
      }
    });

    return () => unsub();
  }, []);

  // 3. Load the YouTube IFrame API as fallback
  useEffect(() => {
    if (window.YT && window.YT.Player) {
      initYtPlayer();
      return;
    }

    const prevOnReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevOnReady) prevOnReady();
      initYtPlayer();
    };

    if (!document.getElementById('yt-iframe-api-script')) {
      const tag = document.createElement('script');
      tag.id = 'yt-iframe-api-script';
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
    }

    function initYtPlayer() {
      if (ytPlayerRef.current) return;
      const origin = typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : undefined;

      ytPlayerRef.current = new window.YT.Player('opentune-hidden-player', {
        height: '200',
        width: '200',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          ...(origin ? { origin } : {}),
        },
        events: {
          onReady: (event: any) => {
            ytReadyRef.current = true;
            try {
              event.target.setVolume(Math.round(usePlayer.getState().volume * 100));
              event.target.setPlaybackRate?.(useAudioSettings.getState().playbackRate);
            } catch (_) {}
            const pending = pendingYtFallbackRef.current;
            if (pending) {
              pendingYtFallbackRef.current = null;
              try {
                if (pending.autoplay) {
                  event.target.loadVideoById(pending.vid, pending.startSec);
                } else {
                  event.target.cueVideoById(pending.vid, pending.startSec);
                }
              } catch (_) {}
            }
          },
          onStateChange: (event: any) => {
            if (event.data === 0 && usingYtFallbackRef.current && !usePlayer.getState().remoteControlling) {
              // Track ended on YouTube fallback
              try {
                const currentPos = ytPlayerRef.current?.getCurrentTime?.() || 0;
                const dur = ytPlayerRef.current?.getDuration?.() || 0;
                if (dur > 5 && currentPos >= dur - 3) {
                  usePlayer.getState().next(true);
                }
              } catch (_) {}
            }
          },
          onError: () => {
            // Prova prossimo candidato
            if (candidatesRef.current.length > candidateIdxRef.current + 1) {
              candidateIdxRef.current += 1;
              const nextVid = candidatesRef.current[candidateIdxRef.current];
              activeVideoIdRef.current = nextVid;
              try {
                if (usePlayer.getState().isPlaying) {
                  ytPlayerRef.current.loadVideoById(nextVid, 0);
                } else {
                  ytPlayerRef.current.cueVideoById(nextVid, 0);
                }
              } catch (_) {}
            }
          },
        },
      });
    }
  }, []);

  // 4. Current track playback
  useEffect(() => {
    const pauseYt = () => {
      pendingYtFallbackRef.current = null;
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch (_) {}
      }
    };

    if (!currentTrack) {
      audioLoadingRef.current = false;
      usingYtFallbackRef.current = false;
      activeVideoIdRef.current = null;
      pendingSeekRef.current = null;
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.removeAttribute('src');
        audioElRef.current.load();
      }
      pauseYt();
      return;
    }

    if (remoteControlling) {
      audioLoadingRef.current = false;
      // Stay silent locally when acting as a remote controller for another device
      if (audioElRef.current) audioElRef.current.pause();
      pauseYt();
      return;
    }

    let isCancelled = false;
    audioLoadingRef.current = true;
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.removeAttribute('src');
    }
    const stateSnap = usePlayer.getState();
    if (stateSnap.seekTarget !== null && Number.isFinite(stateSnap.seekTarget)) {
      pendingSeekRef.current = Math.max(0, stateSnap.seekTarget);
      usePlayer.setState({ seekTarget: null });
    } else if (stateSnap.position > 0) {
      pendingSeekRef.current = stateSnap.position;
    } else {
      pendingSeekRef.current = null;
    }

    // A. Fetch synced lyrics
    if (!currentTrack.lyrics || currentTrack.lyrics.length === 0) {
      fetchLyrics(currentTrack.title, currentTrack.artistName, currentTrack.duration).then((lyrics) => {
        if (!isCancelled && lyrics && lyrics.length > 0) {
          const { queue, index } = usePlayer.getState();
          if (queue[index]?.id === currentTrack.id) {
            const updated = [...queue];
            updated[index] = { ...updated[index], lyrics };
            usePlayer.setState({ queue: updated });
          }
        }
      });
    }

    // B. Resolve audio stream and start playback
    async function startAudio() {
      let vid = currentTrack.videoId;

      if (!vid) {
        const candidates = await resolveYouTubeCandidates(currentTrack.title, currentTrack.artistName);
        if (isCancelled) return;
        candidatesRef.current = candidates;
        candidateIdxRef.current = 0;
        vid = candidates[0] || undefined;

        if (vid) {
          const { queue, index } = usePlayer.getState();
          if (queue[index]?.id === currentTrack.id) {
            const updated = [...queue];
            updated[index] = { ...updated[index], videoId: vid };
            usePlayer.setState({ queue: updated });
          }
        }
      } else {
        candidatesRef.current = [vid];
        candidateIdxRef.current = 0;
      }

      if (isCancelled) return;

      initWebAudio();
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }

      // Avoid double attenuation (volume^2) when WebAudio gainNode manages master volume
      if (audioElRef.current) {
        audioElRef.current.volume = gainNodeRef.current ? 1 : usePlayer.getState().volume;
      }

      // Startup volume handling: fade in when crossfade is enabled, otherwise restore immediately
      if (gainNodeRef.current && audioCtxRef.current) {
        const curVol = usePlayer.getState().volume;
        const crossfadeSec = useAudioSettings.getState().crossfade;
        gainNodeRef.current.gain.cancelScheduledValues(audioCtxRef.current.currentTime);
        if (crossfadeSec > 0) {
          gainNodeRef.current.gain.setValueAtTime(0, audioCtxRef.current.currentTime);
          gainNodeRef.current.gain.linearRampToValueAtTime(curVol, audioCtxRef.current.currentTime + Math.min(crossfadeSec, 2));
        } else {
          gainNodeRef.current.gain.setTargetAtTime(curVol, audioCtxRef.current.currentTime, 0.05);
        }
      }

      // Attempt our high-fidelity native stream first
      if (vid && audioElRef.current) {
        const streamSrc = `/api/stream/${vid}`;
        usingYtFallbackRef.current = false;
        activeVideoIdRef.current = vid;
        pauseYt();

        audioElRef.current.src = streamSrc;
        audioLoadingRef.current = false;
        if (pendingSeekRef.current !== null && audioElRef.current.readyState >= 1) {
          audioElRef.current.currentTime = pendingSeekRef.current;
          pendingSeekRef.current = null;
        }

        if (usePlayer.getState().isPlaying) {
          audioElRef.current.play().catch((err) => {
            if (isCancelled || err?.name === 'AbortError' || err?.name === 'NotAllowedError') return;
            fallbackToYouTube(vid!);
          });
        }

        // C. Gapless preload for the next track in queue
        const { queue, index } = usePlayer.getState();
        const nextTrack = queue[index + 1];
        if (nextTrack && useAudioSettings.getState().gapless) {
          if (nextTrack.videoId) {
            fetch(`/api/stream/resolve/${nextTrack.videoId}`).catch(() => {});
          } else {
            resolveYouTubeCandidates(nextTrack.title, nextTrack.artistName)
              .then((candidates) => {
                if (candidates[0]) {
                  fetch(`/api/stream/resolve/${candidates[0]}`).catch(() => {});
                }
              })
              .catch(() => {});
          }
        }
      } else if (currentTrack.streamUrl && audioElRef.current) {
        // Anteprima iTunes
        usingYtFallbackRef.current = false;
        activeVideoIdRef.current = null;
        pauseYt();
        audioElRef.current.src = `/api/stream-url?u=${encodeURIComponent(currentTrack.streamUrl)}`;
        audioLoadingRef.current = false;
        if (pendingSeekRef.current !== null && audioElRef.current.readyState >= 1) {
          audioElRef.current.currentTime = pendingSeekRef.current;
          pendingSeekRef.current = null;
        }
        if (usePlayer.getState().isPlaying) {
          audioElRef.current.play().catch(() => {});
        }
      } else {
        audioLoadingRef.current = false;
      }
    }

    function fallbackToYouTube(vid: string) {
      if (isCancelled) return;
      audioLoadingRef.current = false;
      usingYtFallbackRef.current = true;
      const startSec = pendingSeekRef.current ?? Math.floor(usePlayer.getState().position || 0);
      pendingSeekRef.current = null;
      const autoplay = usePlayer.getState().isPlaying;

      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.removeAttribute('src');
        audioElRef.current.load();
      }
      if (ytPlayerRef.current && ytReadyRef.current) {
        pendingYtFallbackRef.current = null;
        try {
          if (autoplay) {
            ytPlayerRef.current.loadVideoById(vid, startSec);
          } else {
            ytPlayerRef.current.cueVideoById(vid, startSec);
          }
        } catch (_) {}
      } else {
        pendingYtFallbackRef.current = { vid, startSec, autoplay };
      }
    }

    startAudio();

    return () => {
      isCancelled = true;
      audioLoadingRef.current = false;
    };
  }, [currentTrack?.id, remoteControlling]);

  // 5. Play / Pausa
  useEffect(() => {
    if (remoteControlling) return;

    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended' && isPlaying) {
      audioCtxRef.current.resume().catch(() => {});
    }

    if (!usingYtFallbackRef.current && audioElRef.current && audioElRef.current.getAttribute('src')) {
      if (isPlaying) {
        audioElRef.current.play().catch(() => {});
      } else {
        audioElRef.current.pause();
      }
    } else if (usingYtFallbackRef.current && ytPlayerRef.current && ytReadyRef.current) {
      try {
        if (isPlaying) {
          ytPlayerRef.current.playVideo();
        } else {
          ytPlayerRef.current.pauseVideo();
        }
      } catch (_) {}
    } else if (usingYtFallbackRef.current && pendingYtFallbackRef.current) {
      pendingYtFallbackRef.current.autoplay = isPlaying;
    }
  }, [isPlaying, remoteControlling]);

  // 6. Volume
  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(volume, audioCtxRef.current.currentTime, 0.03);
      if (audioElRef.current) audioElRef.current.volume = 1;
    } else if (audioElRef.current) {
      audioElRef.current.volume = volume;
    }
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.setVolume(Math.round(volume * 100));
      } catch (_) {}
    }
  }, [volume]);

  // 6b. Playback rate
  useEffect(() => {
    const rate = playbackRate || 1;
    if (audioElRef.current) {
      audioElRef.current.playbackRate = rate;
      audioElRef.current.preservesPitch = true;
    }
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.setPlaybackRate?.(rate);
      } catch (_) {}
    }
  }, [playbackRate, currentTrack?.id]);

  // 6c. Sleep Timer with soft 3-second final fade-out
  useEffect(() => {
    if (!sleepEndAt) return;
    const applyVolumeRatio = (ratio: number) => {
      const targetVol = usePlayer.getState().volume * Math.max(0, Math.min(1, ratio));
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.setTargetAtTime(targetVol, audioCtxRef.current.currentTime, 0.08);
      } else if (audioElRef.current) {
        audioElRef.current.volume = targetVol;
      }
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.setVolume(Math.round(targetVol * 100));
        } catch (_) {}
      }
    };

    const timer = setInterval(() => {
      const remaining = sleepEndAt - Date.now();
      if (remaining <= 0) {
        clearInterval(timer);
        usePlayer.setState({ isPlaying: false, sleepEndAt: null, sleepEndOfTrack: false });
        setTimeout(() => applyVolumeRatio(1), 80);
        return;
      }
      if (remaining <= 3000 && usePlayer.getState().isPlaying) {
        applyVolumeRatio(remaining / 3000);
      }
    }, 300);

    return () => {
      clearInterval(timer);
      setTimeout(() => {
        if (!usePlayer.getState().sleepEndAt) {
          applyVolumeRatio(1);
        }
      }, 90);
    };
  }, [sleepEndAt]);

  // 7. Progress polling and Crossfade ramp
  useEffect(() => {
    if (!isPlaying || remoteControlling) return;

    const interval = setInterval(() => {
      const liveState = usePlayer.getState();
      const liveTrack = liveState.queue[liveState.index];
      const liveVol = liveState.volume;

      if (!usingYtFallbackRef.current && audioElRef.current && !audioElRef.current.paused) {
        const curTime = audioElRef.current.currentTime;
        const dur = audioElRef.current.duration;
        usePlayer.setState({ position: curTime });

        const { abLoopStart, abLoopEnd } = liveState;
        if (
          abLoopStart !== null &&
          abLoopEnd !== null &&
          abLoopEnd > abLoopStart + 0.5 &&
          curTime >= abLoopEnd &&
          Date.now() - lastAbJumpRef.current > 400
        ) {
          lastAbJumpRef.current = Date.now();
          liveState.seek(abLoopStart);
          return;
        }

        if (dur && !isNaN(dur) && dur > 0 && liveTrack && Math.abs(liveTrack.duration - Math.round(dur)) > 2) {
          const updated = [...liveState.queue];
          updated[liveState.index] = { ...updated[liveState.index], duration: Math.round(dur) };
          usePlayer.setState({ queue: updated });
        }

        // Crossfade ramp
        const crossfadeSec = useAudioSettings.getState().crossfade;
        if (crossfadeSec > 0 && dur > crossfadeSec * 2) {
          if (curTime >= dur - crossfadeSec) {
            const remaining = dur - curTime;
            if (gainNodeRef.current && audioCtxRef.current) {
              const fadeVol = Math.max(0, (remaining / crossfadeSec) * liveVol);
              gainNodeRef.current.gain.setTargetAtTime(fadeVol, audioCtxRef.current.currentTime, 0.1);
            }
          } else if (gainNodeRef.current && audioCtxRef.current && gainNodeRef.current.gain.value < liveVol - 0.05) {
            // If faded out and the user scrubbed backward, restore full gain
            gainNodeRef.current.gain.setTargetAtTime(liveVol, audioCtxRef.current.currentTime, 0.1);
          }
        } else if (
          !liveState.sleepEndAt &&
          gainNodeRef.current &&
          audioCtxRef.current &&
          Math.abs(gainNodeRef.current.gain.value - liveVol) > 0.05
        ) {
          gainNodeRef.current.gain.setTargetAtTime(liveVol, audioCtxRef.current.currentTime, 0.05);
        }
      } else if (usingYtFallbackRef.current && ytPlayerRef.current && ytReadyRef.current) {
        try {
          const time = ytPlayerRef.current.getCurrentTime();
          if (typeof time === 'number' && !isNaN(time)) {
            usePlayer.setState({ position: time });
            const { abLoopStart, abLoopEnd } = liveState;
            if (
              abLoopStart !== null &&
              abLoopEnd !== null &&
              abLoopEnd > abLoopStart + 0.5 &&
              time >= abLoopEnd &&
              Date.now() - lastAbJumpRef.current > 500
            ) {
              lastAbJumpRef.current = Date.now();
              liveState.seek(abLoopStart);
            }
          }
        } catch (_) {}
      }
    }, 250);

    return () => clearInterval(interval);
  }, [isPlaying, currentTrack?.id, remoteControlling]);

  // 8. Seek
  useEffect(() => {
    if (seekTarget === null || remoteControlling) return;

    if (audioLoadingRef.current) {
      pendingSeekRef.current = seekTarget;
      if (pendingYtFallbackRef.current) {
        pendingYtFallbackRef.current.startSec = seekTarget;
      }
      usePlayer.setState({ seekTarget: null });
      return;
    }

    if (!usingYtFallbackRef.current && audioElRef.current && audioElRef.current.getAttribute('src')) {
      if (audioElRef.current.readyState >= 1) {
        audioElRef.current.currentTime = seekTarget;
        pendingSeekRef.current = null;
      } else {
        pendingSeekRef.current = seekTarget;
      }
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.cancelScheduledValues(audioCtxRef.current.currentTime);
        gainNodeRef.current.gain.setTargetAtTime(usePlayer.getState().volume, audioCtxRef.current.currentTime, 0.05);
      }
      if (usePlayer.getState().isPlaying && audioElRef.current.paused) {
        audioElRef.current.play().catch(() => {});
      }
      usePlayer.setState({ seekTarget: null });
    } else if (usingYtFallbackRef.current && ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.seekTo(seekTarget, true);
        if (usePlayer.getState().isPlaying) {
          ytPlayerRef.current.playVideo();
        }
      } catch (_) {}
      pendingSeekRef.current = null;
      usePlayer.setState({ seekTarget: null });
    } else {
      pendingSeekRef.current = seekTarget;
      if (pendingYtFallbackRef.current) {
        pendingYtFallbackRef.current.startSec = seekTarget;
      }
      usePlayer.setState({ seekTarget: null });
    }
  }, [seekTarget, remoteControlling]);

  const handleAudioEnded = () => {
    const { volume: liveVol, sleepEndAt: activeSleep } = usePlayer.getState();
    if (!activeSleep && gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.cancelScheduledValues(audioCtxRef.current.currentTime);
      gainNodeRef.current.gain.setTargetAtTime(liveVol, audioCtxRef.current.currentTime, 0.05);
    }
    usePlayer.getState().next(true);
  };

  const handleLoadedMetadata = () => {
    if (audioElRef.current) {
      const rate = useAudioSettings.getState().playbackRate || 1;
      audioElRef.current.playbackRate = rate;
      audioElRef.current.preservesPitch = true;
      if (pendingSeekRef.current !== null) {
        audioElRef.current.currentTime = pendingSeekRef.current;
        pendingSeekRef.current = null;
      }
    }
  };

  const handleAudioError = () => {
    if (usingYtFallbackRef.current || !audioElRef.current?.getAttribute('src')) return;
    audioLoadingRef.current = false;
    const vid = activeVideoIdRef.current || usePlayer.getState().current()?.videoId;
    if (vid) {
      usingYtFallbackRef.current = true;
      const startSec = pendingSeekRef.current ?? Math.floor(usePlayer.getState().position || 0);
      pendingSeekRef.current = null;
      const autoplay = usePlayer.getState().isPlaying;
      audioElRef.current.pause();
      audioElRef.current.removeAttribute('src');
      audioElRef.current.load();

      if (ytPlayerRef.current && ytReadyRef.current) {
        pendingYtFallbackRef.current = null;
        try {
          if (autoplay) {
            ytPlayerRef.current.loadVideoById(vid, startSec);
          } else {
            ytPlayerRef.current.cueVideoById(vid, startSec);
          }
        } catch (_) {}
      } else {
        pendingYtFallbackRef.current = { vid, startSec, autoplay };
      }
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 0,
        right: 0,
        width: 200,
        height: 200,
        opacity: 0.001,
        pointerEvents: 'none',
        zIndex: -10,
      }}
      aria-hidden="true"
    >
      <div id="opentune-hidden-player" />
      <audio
        ref={audioElRef}
        crossOrigin="anonymous"
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />
    </div>
  );
}
