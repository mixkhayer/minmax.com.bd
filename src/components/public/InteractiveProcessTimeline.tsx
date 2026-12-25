import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Language } from '../../core/types';
import {
  PROCESS_TIMELINE_AUDIO_SRC,
  PROCESS_TIMELINE_IMAGE_SRC,
  PROCESS_TIMELINE_STEPS,
  PROCESS_TIMELINE_TOTAL_AUDIO_S,
  PROCESS_TIMELINE_VIDEO_SRC,
  ProcessTimelinePlaybackMode,
  ProcessTimelineStep,
  ProcessTimelineStoryCompletePayload,
  ProcessTimelineTriggerSource,
  computeAudioStoryProgress,
  computeStepRailProgress,
  resolveProcessStepIndexAtTime,
} from '../../core/processTimeline';

export interface InteractiveProcessTimelineProps {
  language?: Language;
  imageSrc?: string;
  videoSrc?: string;
  audioSrc?: string;
  variant?: 'full' | 'hero';
  /** Displayed on the slim bottom location/certification line in hero mode. */
  heroBadgeLocation?: string;
  /** Displayed on the right side of the slim bottom location/certification line in hero mode. */
  heroBadgeIso?: string;
  onNavigate?: (path: string) => void;
  /** Optional non-blocking hook for ERP / Antigravity lead or telemetry triggers. */
  onStepChange?: (
    step: ProcessTimelineStep,
    index: number,
    source: ProcessTimelineTriggerSource
  ) => void;
  /** Optional non-blocking hook fired once when a full 01 -> 07 story finishes. */
  onStoryComplete?: (payload: ProcessTimelineStoryCompletePayload) => void;
  className?: string;
}

const TOTAL_STEPS = PROCESS_TIMELINE_STEPS.length;

function scheduleNonBlocking(fn: () => void): void {
  const run = () => {
    try {
      fn();
    } catch {
      // Never allow external ERP/webhook hooks to disrupt timeline rendering.
    }
  };
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(run);
  } else {
    window.setTimeout(run, 0);
  }
}

export const InteractiveProcessTimeline: React.FC<InteractiveProcessTimelineProps> = ({
  language = 'en',
  imageSrc = PROCESS_TIMELINE_IMAGE_SRC,
  videoSrc = PROCESS_TIMELINE_VIDEO_SRC,
  audioSrc = PROCESS_TIMELINE_AUDIO_SRC,
  variant = 'full',
  heroBadgeLocation = 'Hotapara Industrial Zone, Gazipur, Bangladesh',
  heroBadgeIso = 'ISO 9001 · 14001 · 45001 · EN 15512',
  onNavigate,
  onStepChange,
  onStoryComplete,
  className = '',
}) => {
  const isBn = language === 'bn';
  const isHero = variant === 'hero';
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [playbackMode, setPlaybackMode] = useState<ProcessTimelinePlaybackMode>('idle');
  const [hasCompleted, setHasCompleted] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [showStillScene, setShowStillScene] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const activeIndexRef = useRef(0);
  const storyStartedAtRef = useRef<number>(0);
  const completionFiredRef = useRef<boolean>(false);
  const hasAutoStartedRef = useRef<boolean>(false);
  const onStepChangeRef = useRef(onStepChange);
  const onStoryCompleteRef = useRef(onStoryComplete);

  useEffect(() => {
    onStepChangeRef.current = onStepChange;
  }, [onStepChange]);

  useEffect(() => {
    onStoryCompleteRef.current = onStoryComplete;
  }, [onStoryComplete]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (ev: MediaQueryListEvent) => setReducedMotion(ev.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const setProgressScale = useCallback((ratio: number) => {
    const el = progressBarRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    el.style.transform = `scaleX(${clamped.toFixed(4)})`;
  }, []);

  const emitStepChange = useCallback(
    (index: number, source: ProcessTimelineTriggerSource) => {
      const clamped = Math.max(0, Math.min(TOTAL_STEPS - 1, index));
      const step = PROCESS_TIMELINE_STEPS[clamped];
      if (!step) return;
      const cb = onStepChangeRef.current;
      if (cb) {
        scheduleNonBlocking(() => cb(step, clamped, source));
      }
    },
    []
  );

  const emitStoryComplete = useCallback((mode: 'audio' | 'timer') => {
    if (completionFiredRef.current) return;
    completionFiredRef.current = true;
    const elapsed =
      storyStartedAtRef.current > 0
        ? Math.max(0, Math.round(performance.now() - storyStartedAtRef.current))
        : 0;
    const cb = onStoryCompleteRef.current;
    if (cb) {
      const payload: ProcessTimelineStoryCompletePayload = {
        mode,
        totalDurationMs:
          elapsed > 0 ? elapsed : Math.round(PROCESS_TIMELINE_TOTAL_AUDIO_S * 1000),
        completedAt: new Date().toISOString(),
      };
      scheduleNonBlocking(() => cb(payload));
    }
  }, []);

  const applyActiveStep = useCallback(
    (nextIndex: number, source: ProcessTimelineTriggerSource) => {
      const clamped = Math.max(0, Math.min(TOTAL_STEPS - 1, nextIndex));
      if (clamped === activeIndexRef.current && source !== 'manual') return;
      activeIndexRef.current = clamped;
      setActiveIndex(clamped);
      emitStepChange(clamped, source);
    },
    [emitStepChange]
  );

  const syncVideoPlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || videoFailed || reducedMotion) return;
    video.muted = true;
    setShowStillScene(false);
    video.play().catch(() => {
      // Browser blocked autoplay silently — poster/still frame remains crisp.
    });
  }, [reducedMotion, videoFailed]);

  const syncVideoPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    try {
      video.pause();
    } catch {
      // ignore
    }
  }, []);

  // Ensure reliable muted autoplay in hero mode (retries on metadata/canplay/visibilitychange)
  useEffect(() => {
    if (reducedMotion || videoFailed) return undefined;

    if (isHero) {
      const video = videoRef.current;
      if (!video) return undefined;

      const attemptHeroPlay = () => {
        if (video.ended) return;
        video.defaultMuted = true;
        video.muted = true;
        video.playsInline = true;
        setPlaybackMode('timer');
        const promise = video.play();
        if (promise && typeof promise.then === 'function') {
          promise
            .then(() => {
              hasAutoStartedRef.current = true;
              if (storyStartedAtRef.current === 0) {
                storyStartedAtRef.current = performance.now();
              }
              setIsPlaying(true);
              setVideoReady(true);
              setShowStillScene(false);
            })
            .catch(() => {
              // Browser deferred playback before buffer ready or awaiting gesture — listeners below retry cleanly.
            });
        }
      };

      const onReady = () => {
        if (video.paused && !video.ended) attemptHeroPlay();
      };
      const onVisibility = () => {
        if (document.visibilityState === 'visible' && video.paused && !video.ended) {
          attemptHeroPlay();
        }
      };

      video.addEventListener('loadedmetadata', onReady);
      video.addEventListener('canplay', onReady);
      video.addEventListener('canplaythrough', onReady);
      document.addEventListener('visibilitychange', onVisibility);
      attemptHeroPlay();

      return () => {
        video.removeEventListener('loadedmetadata', onReady);
        video.removeEventListener('canplay', onReady);
        video.removeEventListener('canplaythrough', onReady);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }

    if (hasAutoStartedRef.current) return undefined;

    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && !hasAutoStartedRef.current) {
          hasAutoStartedRef.current = true;
          const video = videoRef.current;
          if (video) {
            setPlaybackMode('timer');
            video.muted = true;
            video
              .play()
              .then(() => {
                storyStartedAtRef.current = performance.now();
                setIsPlaying(true);
                setShowStillScene(false);
              })
              .catch(() => {
                setPlaybackMode('idle');
              });
          }
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(stage);
    return () => observer.disconnect();
  }, [isHero, reducedMotion, videoFailed]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      const video = videoRef.current;
      if (audio) {
        try {
          audio.pause();
        } catch {
          // ignore
        }
      }
      if (video) {
        try {
          video.pause();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Sync active stage smoothly from video timeupdate and stop cleanly at end (no loop)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    const handlePlaying = () => {
      setVideoReady(true);
      setShowStillScene(false);
    };

    const handleTimeUpdate = () => {
      if (playbackMode === 'audio') return;
      const t = video.currentTime || 0;
      const dur =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : PROCESS_TIMELINE_TOTAL_AUDIO_S;
      setProgressScale(computeAudioStoryProgress(t, dur));
      const idx = resolveProcessStepIndexAtTime(t);
      if (idx !== activeIndexRef.current) {
        applyActiveStep(idx, 'timer');
      }
    };

    const handleVideoEnded = () => {
      if (playbackMode === 'audio') return;
      if (isHero) {
        // Seamlessly restart from Stage 01 so the hero video never freezes on the last scene.
        setProgressScale(0);
        setHasCompleted(false);
        completionFiredRef.current = false;
        activeIndexRef.current = 0;
        setActiveIndex(0);
        try {
          video.currentTime = 0;
        } catch {
          // ignore
        }
        video.play().catch(() => {
          // loop attribute keeps playback active
        });
        return;
      }
      // Play once cleanly in full mode and rest on the final After-Sales Support scene.
      setProgressScale(1);
      setIsPlaying(false);
      setHasCompleted(true);
      if (activeIndexRef.current !== TOTAL_STEPS - 1) {
        activeIndexRef.current = TOTAL_STEPS - 1;
        setActiveIndex(TOTAL_STEPS - 1);
      }
      emitStoryComplete('timer');
    };

    const handleVideoError = () => {
      setVideoFailed(true);
    };

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleVideoEnded);
    video.addEventListener('error', handleVideoError);

    return () => {
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('ended', handleVideoEnded);
      video.removeEventListener('error', handleVideoError);
    };
  }, [applyActiveStep, emitStoryComplete, isHero, playbackMode, setProgressScale]);

  // Attach on-demand voiceover audio listeners in full mode only
  useEffect(() => {
    if (isHero) return undefined;
    const audio = audioRef.current;
    if (!audio) return undefined;

    const handleTimeUpdate = () => {
      if (playbackMode !== 'audio') return;
      const t = audio.currentTime || 0;
      const dur =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : PROCESS_TIMELINE_TOTAL_AUDIO_S;
      setProgressScale(computeAudioStoryProgress(t, dur));
      const idx = resolveProcessStepIndexAtTime(t);
      if (idx !== activeIndexRef.current) {
        applyActiveStep(idx, 'audio');
      }
      const video = videoRef.current;
      if (video && Math.abs((video.currentTime || 0) - t) > 0.35) {
        try {
          video.currentTime = t;
        } catch {
          // ignore
        }
      }
    };

    const handleEnded = () => {
      setProgressScale(1);
      setIsPlaying(false);
      setHasCompleted(true);
      syncVideoPause();
      emitStoryComplete('audio');
    };

    const handleError = () => {
      setAudioUnavailable(true);
      if (playbackMode === 'audio') {
        setPlaybackMode('timer');
        syncVideoPlay();
        setIsPlaying(true);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, [applyActiveStep, emitStoryComplete, isHero, playbackMode, setProgressScale, syncVideoPause, syncVideoPlay]);

  const handleTogglePlay = useCallback(async () => {
    const audio = audioRef.current;
    const video = videoRef.current;

    if (isPlaying) {
      syncVideoPause();
      if (audio && !audio.paused) {
        try {
          audio.pause();
        } catch {
          // ignore
        }
      }
      setIsPlaying(false);
      return;
    }

    const startIdx = hasCompleted ? 0 : activeIndexRef.current;
    const startTimeS = PROCESS_TIMELINE_STEPS[startIdx]?.startTimeS ?? 0;
    if (hasCompleted) {
      setHasCompleted(false);
      completionFiredRef.current = false;
      activeIndexRef.current = 0;
      setActiveIndex(0);
    }

    if (video && Math.abs((video.currentTime || 0) - startTimeS) > 0.3) {
      try {
        video.currentTime = startTimeS;
      } catch {
        // ignore
      }
    }

    if (audioUnavailable || isMuted || !audio) {
      setPlaybackMode('timer');
      storyStartedAtRef.current = performance.now();
      syncVideoPlay();
      setIsPlaying(true);
      return;
    }

    try {
      audio.muted = false;
      try {
        audio.currentTime = startTimeS;
      } catch {
        // allow on-demand load
      }
      storyStartedAtRef.current = performance.now();
      setPlaybackMode('audio');
      syncVideoPlay();
      await audio.play();
      setIsPlaying(true);
    } catch {
      setAudioUnavailable(true);
      setPlaybackMode('timer');
      syncVideoPlay();
      setIsPlaying(true);
    }
  }, [audioUnavailable, hasCompleted, isMuted, isPlaying, syncVideoPause, syncVideoPlay]);

  const handleReplay = useCallback(() => {
    completionFiredRef.current = false;
    setHasCompleted(false);
    setShowStillScene(false);
    activeIndexRef.current = 0;
    setActiveIndex(0);
    setProgressScale(0);
    emitStepChange(0, 'manual');

    const video = videoRef.current;
    if (video) {
      try {
        video.currentTime = 0;
      } catch {
        // ignore
      }
    }

    setPlaybackMode('timer');
    storyStartedAtRef.current = performance.now();
    syncVideoPlay();
    setIsPlaying(true);
  }, [emitStepChange, setProgressScale, syncVideoPlay]);

  const handleToggleMute = useCallback(async () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = nextMuted;

    if (!nextMuted && !audioUnavailable && isPlaying) {
      try {
        const video = videoRef.current;
        if (video) {
          audio.currentTime = video.currentTime || 0;
        }
        setPlaybackMode('audio');
        await audio.play();
      } catch {
        setAudioUnavailable(true);
        setPlaybackMode('timer');
      }
    } else if (nextMuted && playbackMode === 'audio') {
      try {
        audio.pause();
      } catch {
        // ignore
      }
      setPlaybackMode('timer');
    }
  }, [audioUnavailable, isMuted, isPlaying, playbackMode]);

  const handleSelectStep = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_STEPS - 1, index));
      const targetStep = PROCESS_TIMELINE_STEPS[clamped];
      if (!targetStep) return;

      setHasCompleted(false);
      completionFiredRef.current = false;
      activeIndexRef.current = clamped;
      setActiveIndex(clamped);
      setShowStillScene(true);
      emitStepChange(clamped, 'manual');

      const video = videoRef.current;
      if (video && !videoFailed) {
        const seekTime = Math.min(targetStep.startTimeS + 0.85, targetStep.endTimeS - 0.15);
        try {
          video.currentTime = Math.max(targetStep.startTimeS, seekTime);
        } catch {
          // ignore
        }
        if (isPlaying) {
          window.setTimeout(() => setShowStillScene(false), 180);
        }
      }

      const audio = audioRef.current;
      if (playbackMode === 'audio' && audio && !audioUnavailable) {
        try {
          audio.currentTime = targetStep.startTimeS;
        } catch {
          // ignore
        }
        setProgressScale(computeAudioStoryProgress(targetStep.startTimeS));
      } else {
        setProgressScale(computeStepRailProgress(clamped));
      }
    },
    [audioUnavailable, emitStepChange, isPlaying, playbackMode, setProgressScale, videoFailed]
  );

  const activeStep = PROCESS_TIMELINE_STEPS[activeIndex] ?? PROCESS_TIMELINE_STEPS[0];
  const displayStillSrc = activeStep.sceneImageSrc || imageSrc;
  const shouldShowStill = videoFailed || reducedMotion || !videoReady || showStillScene;

  return (
    <div
      ref={stageRef}
      data-testid="interactive-process-timeline"
      className={
        isHero
          ? `relative w-full h-full min-h-[360px] sm:min-h-[420px] lg:min-h-[470px] flex flex-col justify-center bg-transparent select-none ${className}`
          : `relative w-full overflow-hidden rounded-none border-0 bg-[#0F172A] aspect-[16/10] sm:aspect-[16/9] min-h-[380px] sm:min-h-[460px] lg:min-h-[540px] max-h-[780px] select-none ${className}`
      }
    >
      {/* On-demand voiceover audio (used in full mode only) */}
      {!isHero && (
        <audio
          ref={audioRef}
          preload="none"
          src={audioSrc}
          muted={isMuted}
          aria-hidden="true"
          className="hidden"
        />
      )}

      {isHero ? (
        <>
          {/* Borderless taller video frame extended upper & lower to balance the hero section */}
          <div
            className="relative w-full flex-1 min-h-[360px] sm:min-h-[410px] lg:min-h-[440px] overflow-hidden bg-transparent"
            style={{
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, #000 3.5%, #000 96.5%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 3.5%, #000 96.5%, transparent 100%)',
              WebkitMaskComposite: 'source-in',
              maskImage:
                'linear-gradient(to right, transparent 0%, #000 3.5%, #000 96.5%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 3.5%, #000 96.5%, transparent 100%)',
              maskComposite: 'intersect',
            }}
          >
            {!videoFailed && (
              <video
                ref={videoRef}
                data-testid="timeline-video"
                src={videoSrc}
                poster={imageSrc}
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                aria-label={
                  isBn
                    ? 'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি ৭-ধাপ অ্যানিমেটেড প্রকল্প প্রক্রিয়া ভিডিও'
                    : 'MinMax Rack Industry 7-stage turnkey animated delivery video'
                }
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
            )}

            <img
              data-testid="timeline-scene-still"
              src={displayStillSrc}
              alt={`${activeStep.step}. ${isBn ? activeStep.titleBn : activeStep.titleEn} — ${
                isBn ? activeStep.deliverableBn : activeStep.deliverableEn
              }`}
              width={1200}
              height={670}
              fetchPriority="high"
              decoding="sync"
              className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ease-out pointer-events-none ${
                shouldShowStill ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Sleek upper-left 1–7 stage layer shown cleanly inside the autoplaying video */}
            <div
              data-testid="timeline-stage-overlay"
              className="pointer-events-none absolute top-4 left-4 z-10 inline-flex items-center gap-2 rounded-sm px-2.5 py-1 text-[11px] text-white backdrop-blur-md border border-white/15"
              style={{ backgroundColor: 'rgba(9, 15, 30, 0.58)' }}
            >
              <span className="font-mono font-semibold text-[#BAE6FD] tabular-nums shrink-0">
                {activeStep.step} / 07
              </span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span
                data-testid="timeline-active-title"
                className="font-display font-medium tracking-tight truncate max-w-[180px] sm:max-w-none"
              >
                {isBn ? activeStep.titleBn : activeStep.titleEn}
              </span>
            </div>
          </div>

          {/* Transparent caption row matching hero background (zero dark bar box) */}
          <div className="pt-2 px-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] bg-transparent shrink-0">
            <span className="font-medium text-[var(--text-secondary)] truncate">
              {heroBadgeLocation}
            </span>
            <span className="font-mono font-semibold text-[var(--brand-interactive)] shrink-0 whitespace-nowrap">
              {heroBadgeIso}
            </span>
          </div>
        </>
      ) : (
        <>
          {/* Smooth 7-scene animated MP4 video (plays once from scene 01 to 07 with silky dissolves, no loop) */}
          {!videoFailed && (
            <video
              ref={videoRef}
              data-testid="timeline-video"
              src={videoSrc}
              poster={imageSrc}
              muted
              playsInline
              preload="none"
              aria-label={
                isBn
                  ? 'মিনম্যাক্স র‍্যাক ইন্ডাস্ট্রি ৭-ধাপ অ্যানিমেটেড প্রকল্প প্রক্রিয়া ভিডিও'
                  : 'MinMax Rack Industry 7-stage turnkey animated delivery video'
              }
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          )}

          <img
            data-testid="timeline-scene-still"
            src={displayStillSrc}
            alt={`${activeStep.step}. ${isBn ? activeStep.titleBn : activeStep.titleEn} — ${
              isBn ? activeStep.deliverableBn : activeStep.deliverableEn
            }`}
            width={1200}
            height={670}
            decoding="async"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ease-out pointer-events-none ${
              shouldShowStill ? 'opacity-100' : 'opacity-0'
            }`}
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#090F1E]/65 via-[#090F1E]/20 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#090F1E]/85 via-[#090F1E]/30 to-transparent"
          />

          <div className="relative z-10 flex items-center justify-between gap-2 max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5">
            <div className="min-w-0 flex items-center gap-2 text-[11px] sm:text-xs text-white">
              <span
                data-testid="timeline-active-title"
                className="font-display font-semibold truncate drop-shadow-sm"
              >
                {isBn ? activeStep.titleBn : activeStep.titleEn}
              </span>
            </div>

            <div className="print:hidden flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="timeline-play-btn"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                title={isPlaying ? 'Pause' : 'Play'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-[#0F172A]/65 hover:bg-[#1E3A8A]/90 border border-white/20 text-white backdrop-blur-sm transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                data-testid="timeline-mute-btn"
                onClick={handleToggleMute}
                aria-pressed={isMuted}
                aria-label={isMuted ? 'Enable voiceover' : 'Mute voiceover'}
                title={isMuted ? 'Enable voiceover' : 'Mute'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-[#0F172A]/65 hover:bg-[#1E3A8A]/90 border border-white/20 text-[#BAE6FD] backdrop-blur-sm transition-colors"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              {(isPlaying || hasCompleted || activeIndex > 0) && (
                <button
                  type="button"
                  data-testid="timeline-replay-btn"
                  onClick={handleReplay}
                  aria-label="Restart 7-stage animation"
                  title="Restart"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-[#0F172A]/65 hover:bg-[#1E3A8A]/90 border border-white/20 text-white backdrop-blur-sm transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div
            className="absolute inset-x-0 bottom-0 z-10 border-t border-white/10"
            style={{
              backgroundColor: 'rgba(9, 15, 30, 0.72)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
            }}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 pb-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <p
                  data-testid="timeline-active-deliverable"
                  className="text-xs text-slate-200 truncate"
                >
                  {isBn ? activeStep.deliverableBn : activeStep.deliverableEn}
                </p>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate(activeStep.targetRoute)}
                    className="print:hidden shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-[#BAE6FD] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <span>{isBn ? 'বিস্তারিত' : 'Explore Stage'}</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div aria-hidden="true" className="relative h-[2px] w-full overflow-hidden bg-white/15">
                <div
                  ref={progressBarRef}
                  className="h-full w-full origin-left bg-gradient-to-r from-[#3B82F6] to-[#BAE6FD] will-change-transform"
                  style={{ transform: `scaleX(${computeStepRailProgress(activeIndex).toFixed(4)})` }}
                />
              </div>

              <div
                role="tablist"
                aria-label="MinMax 7-stage delivery process"
                className="grid grid-cols-7 gap-1"
              >
                {PROCESS_TIMELINE_STEPS.map((st) => {
                  const isActive = st.index === activeIndex;
                  const isCompleted = st.index < activeIndex;
                  return (
                    <button
                      key={st.step}
                      type="button"
                      role="tab"
                      data-testid={`timeline-step-${st.step}`}
                      aria-selected={isActive}
                      aria-label={`${st.step}. ${isBn ? st.titleBn : st.titleEn}`}
                      onClick={() => handleSelectStep(st.index)}
                      className={`flex items-center justify-center py-1 text-[10px] font-mono font-semibold transition-colors duration-100 whitespace-nowrap ${
                        isActive
                          ? 'bg-[#1E3A8A] text-[#BAE6FD] border border-[#BAE6FD]/60'
                          : isCompleted
                          ? 'bg-[#3B82F6]/20 text-slate-200 border border-transparent hover:bg-[#3B82F6]/35'
                          : 'bg-white/5 text-slate-300 border border-transparent hover:bg-white/15 hover:text-white'
                      }`}
                    >
                      {st.step}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
