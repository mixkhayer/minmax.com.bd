import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Factory, Layers, ShieldCheck, Sliders } from 'lucide-react';

interface FullHeroBannerProps {
  eyebrow: string;
  headline: string;
  subheadline: string;
  locationText: string;
  isoText: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  onPrimaryCta: () => void;
  onSecondaryCta: () => void;
}

interface StageMeta {
  index: number;
  shortLabel: string;
  ariaLabel: string;
  duration: number;
}

const STAGES: StageMeta[] = [
  { index: 0, shortLabel: 'Consult', ariaLabel: 'Step 1: Order and Consultation', duration: 1700 },
  { index: 1, shortLabel: 'Survey', ariaLabel: 'Step 2: Site Survey', duration: 1700 },
  { index: 2, shortLabel: 'Design', ariaLabel: 'Step 3: Design and Layout Approval', duration: 1700 },
  { index: 3, shortLabel: 'Make', ariaLabel: 'Step 4: Factory Manufacturing', duration: 1700 },
  { index: 4, shortLabel: 'Install', ariaLabel: 'Step 5: Installation', duration: 1700 },
  { index: 5, shortLabel: 'Handover', ariaLabel: 'Step 6: Handover', duration: 1700 },
  { index: 6, shortLabel: 'Support', ariaLabel: 'Step 7: After-Sales Support', duration: 1600 },
  { index: 7, shortLabel: 'Lockup', ariaLabel: 'MinMax Family logo lockup', duration: 2200 },
];

const BOUNDS = (() => {
  let cursor = 0;
  return STAGES.map((s) => {
    const start = cursor;
    cursor += s.duration;
    return { start, end: cursor, duration: s.duration };
  });
})();

const TOTAL_MS = BOUNDS[BOUNDS.length - 1].end; // 14000ms exact

function findStageIndex(ms: number): number {
  const clamped = Math.max(0, Math.min(TOTAL_MS - 1, ms));
  for (let i = 0; i < BOUNDS.length; i++) {
    if (clamped >= BOUNDS[i].start && clamped < BOUNDS[i].end) return i;
  }
  return BOUNDS.length - 1;
}

export const FullHeroBanner: React.FC<FullHeroBannerProps> = ({
  eyebrow,
  headline,
  subheadline,
  locationText,
  isoText,
  primaryCtaLabel,
  secondaryCtaLabel,
  onPrimaryCta,
  onSecondaryCta,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerReadoutRef = useRef<HTMLSpanElement | null>(null);
  const fillRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(true);
  const [pageHidden, setPageHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const elapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const activeIndexRef = useRef(0);
  const pausedRef = useRef(false);

  const isEffectivelyPaused = userPaused || hovered || !inView || pageHidden || reducedMotion;
  pausedRef.current = isEffectivelyPaused;

  const paintProgress = useCallback((ms: number) => {
    const secs = (ms / 1000).toFixed(1).padStart(4, '0');
    if (timerReadoutRef.current) {
      timerReadoutRef.current.textContent = `${secs} / 14.0s`;
    }
    for (let i = 0; i < 7; i++) {
      const fill = fillRefs.current[i];
      if (!fill) continue;
      const b = BOUNDS[i];
      let pct = 0;
      if (ms >= b.end) pct = 100;
      else if (ms > b.start) pct = ((ms - b.start) / b.duration) * 100;
      fill.style.width = `${pct.toFixed(1)}%`;
    }
  }, []);

  const jumpToStage = useCallback(
    (idx: number) => {
      const safe = ((idx % STAGES.length) + STAGES.length) % STAGES.length;
      elapsedRef.current = BOUNDS[safe].start;
      activeIndexRef.current = safe;
      setActiveIndex(safe);
      lastFrameRef.current = null;
      paintProgress(elapsedRef.current);
    },
    [paintProgress]
  );

  const handleRestart = useCallback(() => {
    elapsedRef.current = 0;
    activeIndexRef.current = 0;
    setActiveIndex(0);
    setUserPaused(false);
    lastFrameRef.current = null;
    paintProgress(0);
  }, [paintProgress]);

  const handleTogglePause = useCallback(() => {
    setUserPaused((p) => !p);
    lastFrameRef.current = null;
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        handleTogglePause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        jumpToStage(activeIndexRef.current + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        jumpToStage(activeIndexRef.current - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        jumpToStage(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        jumpToStage(6);
      }
    },
    [handleTogglePause, jumpToStage]
  );

  // Sync reduced motion, page visibility, and viewport intersection
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onMq);

    const onVis = () => {
      setPageHidden(document.hidden);
      lastFrameRef.current = null;
    };
    document.addEventListener('visibilitychange', onVis);

    let observer: IntersectionObserver | null = null;
    if (sectionRef.current && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          setInView(Boolean(entry && entry.isIntersecting));
          lastFrameRef.current = null;
        },
        { threshold: 0.1 }
      );
      observer.observe(sectionRef.current);
    }

    return () => {
      mq.removeEventListener?.('change', onMq);
      document.removeEventListener('visibilitychange', onVis);
      observer?.disconnect();
    };
  }, []);

  // Single requestAnimationFrame loop driving both timeline progress and subtle telemetry particles
  useEffect(() => {
    if (typeof window === 'undefined') return;
    paintProgress(elapsedRef.current);

    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d', { alpha: true }) : null;
    let width = 0;
    let height = 0;

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      a: number;
    }

    const particles: Particle[] = Array.from({ length: 22 }, (_, i) => ({
      x: ((i * 137.5) % 100) / 100,
      y: ((i * 73.1) % 100) / 100,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.008 + (i % 5) * 0.002)) / 60,
      vy: ((i % 3 === 0 ? -1 : 1) * (0.006 + (i % 4) * 0.0018)) / 60,
      r: 1.2 + (i % 3) * 0.65,
      a: 0.22 + (i % 4) * 0.12,
    }));

    const resizeCanvas = () => {
      if (!canvas || !sectionRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    let rafId = 0;
    let running = true;

    const drawParticles = () => {
      if (!ctx || !width || !height) return;
      ctx.clearRect(0, 0, width, height);
      const isDark = document.documentElement.classList.contains('dark') ||
        document.documentElement.getAttribute('data-theme') === 'dark';
      const rgb = isDark ? '156, 217, 231' : '40, 42, 117';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x = (p.x + p.vx + 1) % 1;
        p.y = (p.y + p.vy + 1) % 1;
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(p.a * (isDark ? 0.55 : 0.28)).toFixed(3)})`;
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (!running) return;
      if (pausedRef.current) {
        lastFrameRef.current = null;
        return;
      }
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dt = Math.min(80, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;

      elapsedRef.current = (elapsedRef.current + dt) % TOTAL_MS;
      const nextIdx = findStageIndex(elapsedRef.current);
      if (nextIdx !== activeIndexRef.current) {
        activeIndexRef.current = nextIdx;
        setActiveIndex(nextIdx);
      }
      paintProgress(elapsedRef.current);
      drawParticles();
      rafId = window.requestAnimationFrame(tick);
    };

    if (!isEffectivelyPaused) {
      rafId = window.requestAnimationFrame(tick);
    } else if (reducedMotion) {
      drawParticles();
    }

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [isEffectivelyPaused, paintProgress, reducedMotion]);

  const sectionClass = [
    'mm-fh-section',
    userPaused ? 'is-paused' : '',
    activeIndex === 5 ? 'is-handover' : '',
    activeIndex === 7 ? 'is-lockup' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      ref={sectionRef}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="MinMax Family hero and 7-step engineering process"
      onKeyDown={handleKeyDown}
      onMouseEnter={() => {
        if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
          setHovered(true);
        }
      }}
      onMouseLeave={() => setHovered(false)}
      className={sectionClass}
      data-testid="full-hero-banner"
    >
      <p className="sr-only" aria-live="polite">
        {STAGES[activeIndex]?.ariaLabel}
      </p>

      {/* Ambient dual-theme architectural blueprint layers */}
      <div className="mm-fh-grid" aria-hidden="true" />
      <div className="mm-fh-glow" aria-hidden="true" />
      <div className="mm-fh-orb mm-fh-orb-a" aria-hidden="true" />
      <div className="mm-fh-orb mm-fh-orb-b" aria-hidden="true" />
      <canvas ref={canvasRef} className="mm-fh-particles" aria-hidden="true" />

      {/* Shared SVG definitions (official MinMax gradients, clipPath & wordmark verbatim) */}
      <svg width="0" height="0" className="absolute overflow-hidden pointer-events-none" aria-hidden="true">
        <defs>
          <linearGradient id="mm-fh-outer-ring" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#4B8FCA" />
            <stop offset="50%" stopColor="#375F9C" />
            <stop offset="100%" stopColor="#252C75" />
          </linearGradient>
          <linearGradient id="mm-fh-inner-body" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#282A75" />
            <stop offset="55%" stopColor="#375F9C" />
            <stop offset="100%" stopColor="#498FCC" />
          </linearGradient>
          <clipPath id="mm-fh-inner-clip">
            <ellipse cx="120" cy="59" rx="106.5" ry="49.2" />
          </clipPath>
          <g id="mm-fh-wordmark">
            <path d="M 34 74.5 L 34 46 L 42.2 46 L 47.6 62.6 L 53 46 L 61.2 46 L 61.2 74.5 L 54.6 74.5 L 54.6 56.8 L 49.4 70.6 L 45.8 70.6 L 40.6 56.8 L 40.6 74.5 Z" />
            <rect x="67.2" y="45.2" width="6.6" height="5.0" rx="0.8" />
            <rect x="67.3" y="53.3" width="6.5" height="21.2" rx="0.4" />
            <path d="M 79.2 74.5 L 79.2 53.3 L 85.4 53.3 L 85.4 56.0 C 86.8 53.8 89.0 52.8 91.6 52.8 C 95.4 52.8 97.5 55.4 97.5 60.2 L 97.5 74.5 L 91.1 74.5 L 91.1 61.3 C 91.1 58.6 89.9 57.5 88.2 57.5 C 86.4 57.5 85.5 58.8 85.5 61.5 L 85.5 74.5 Z" />
            <path d="M 104 74.5 L 104 46 L 112.2 46 L 117.6 62.6 L 123 46 L 131.2 46 L 131.2 74.5 L 124.6 74.5 L 124.6 56.8 L 119.4 70.6 L 115.8 70.6 L 110.6 56.8 L 110.6 74.5 Z" />
            <path fillRule="evenodd" d="M 137.4 58.8 L 137.4 54.2 C 139.8 53.2 142.8 52.8 145.6 52.8 C 151.6 52.8 154.6 55.4 154.6 60.8 L 154.6 74.5 L 148.8 74.5 L 148.8 72.3 C 147.2 74.0 145.1 74.9 142.6 74.9 C 138.6 74.9 136.0 72.5 136.0 68.5 C 136.0 64.2 139.2 62.0 144.8 61.6 L 148.4 61.3 L 148.4 60.4 C 148.4 58.2 147.0 57.2 144.4 57.2 C 141.9 57.2 139.6 57.8 137.4 58.8 Z M 148.4 65.2 L 145.6 65.4 C 143.1 65.6 141.8 66.6 141.8 68.2 C 141.8 69.8 143.0 70.7 144.7 70.7 C 146.9 70.7 148.4 69.3 148.4 67.2 Z" />
            <path d="M 160.2 74.5 L 166.1 63.7 L 160.5 53.3 L 167.2 53.3 L 169.8 59.0 L 172.5 53.3 L 179.0 53.3 L 173.4 63.6 L 179.3 74.5 L 172.5 74.5 L 169.6 68.4 L 166.7 74.5 Z" />
          </g>
          <linearGradient id="mm-fh-cyan-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#3A75B5" />
            <stop offset="50%" stopColor="#4EC5E0" />
            <stop offset="100%" stopColor="#8FD4E3" />
          </linearGradient>
          <linearGradient id="mm-fh-steel-panel" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--mm-fh-panel-a)" stopOpacity="0.96" />
            <stop offset="100%" stopColor="var(--mm-fh-panel-b)" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="mm-fh-beam-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#29548F" />
            <stop offset="50%" stopColor="#4B8FCA" />
            <stop offset="100%" stopColor="#4EC5E0" />
          </linearGradient>
          <linearGradient id="mm-fh-lidar-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4EC5E0" stopOpacity="0" />
            <stop offset="50%" stopColor="#8FD4E3" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#4EC5E0" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-10 lg:pt-12 pb-6 sm:pb-8">
        {/* Upper Seamless Split Row: Fixed Left Column + Animated Right 7-Step Process Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* Fixed Left Column — Never moves or animates */}
          <div className="lg:col-span-5 flex flex-col justify-center min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-[var(--mm-fh-ice)] mb-3.5">
              <span
                className="inline-block h-1.5 w-6 rounded-full"
                style={{ backgroundColor: 'var(--mm-fh-cyan)' }}
                aria-hidden="true"
              />
              <span>{eyebrow}</span>
            </div>
            <h1
              data-testid="home-hero-headline"
              className="text-3xl sm:text-4xl xl:text-[2.95rem] font-display font-bold tracking-tight text-[var(--mm-fh-ink)] leading-[1.11] [text-wrap:balance]"
            >
              {headline}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[var(--mm-fh-muted)] leading-relaxed max-w-xl">
              {subheadline}
            </p>
          </div>

          {/* Animated Right Column — 14s 7-Step Process Loop + Closing Stage 08 Lockup */}
          <div className="lg:col-span-7 w-full min-w-0">
            <div className="mm-fh-stage-box" data-testid="hero-seamless-stage">
              <div className="mm-fh-sweep-beam" aria-hidden="true" />
              <div className="mm-fh-corner mm-fh-corner-tl" aria-hidden="true" />
              <div className="mm-fh-corner mm-fh-corner-tr" aria-hidden="true" />
              <div className="mm-fh-corner mm-fh-corner-bl" aria-hidden="true" />
              <div className="mm-fh-corner mm-fh-corner-br" aria-hidden="true" />

              {/* Compact Playback Controls */}
              <div className="mm-fh-controls">
                <div className="mm-fh-live-pill" aria-hidden="true">
                  <span className="mm-fh-live-dot" />
                  <span ref={timerReadoutRef}>00.0 / 14.0s</span>
                </div>
                <button
                  type="button"
                  className="mm-fh-icon-btn"
                  onClick={handleRestart}
                  title="Restart sequence"
                  aria-label="Restart sequence"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="mm-fh-icon-btn"
                  onClick={handleTogglePause}
                  title={userPaused ? 'Play animation' : 'Pause animation'}
                  aria-label={userPaused ? 'Play animation' : 'Pause animation'}
                  aria-pressed={userPaused}
                >
                  {userPaused ? (
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M7 4.5v15l12.5-7.5z" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                  )}
                </button>
              </div>

              {/* STAGE 01: Order & Consultation */}
              <article
                className={`mm-fh-stage${activeIndex === 0 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="Step 1 of 7: Order and Consultation"
                aria-hidden={activeIndex !== 0}
              >
                <div className="mm-fh-stage-copy">
                  <div className="mm-fh-stage-eyebrow">
                    <span className="mm-fh-stage-num">01</span>
                    <span>Order &amp; Consultation</span>
                  </div>
                  <h2 className="mm-fh-stage-title">
                    <span>Order &amp;</span>
                    <br />
                    Consultation
                  </h2>
                  <p className="mm-fh-stage-desc">
                    De-risk your storage investment from day one with exact load specs, SKU throughput analysis, and an ERP-tracked project brief.
                  </p>
                  <div className="mm-fh-stage-tags">
                    <span className="mm-fh-stage-tag">Load &amp; ROI Scoping</span>
                    <span className="mm-fh-stage-tag">ERP-Tracked Brief</span>
                  </div>
                </div>
                <div className="mm-fh-stage-visual">
                  <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
                    <polygon points="295,120 485,180 355,270 165,210" fill="rgba(58,117,181,0.09)" stroke="rgba(143,212,227,0.3)" strokeWidth="1.2" />
                    <path className="mm-fh-draw" d="M295,120 L485,180 L355,270 L165,210 Z" stroke="#4EC5E0" strokeWidth="2" />
                    <path className="mm-fh-draw mm-fh-draw-d1" d="M358,140 L228,230 M422,160 L292,250 M230,165 L420,225" stroke="rgba(143,212,227,0.45)" strokeWidth="1" strokeDasharray="5 5" />
                    <g className="mm-fh-pop mm-fh-pop-d2">
                      <circle cx="295" cy="120" r="6" fill="#0B1530" stroke="#8FD4E3" strokeWidth="2" />
                      <circle cx="295" cy="120" r="2.5" fill="#4EC5E0" />
                      <circle cx="485" cy="180" r="6" fill="#0B1530" stroke="#8FD4E3" strokeWidth="2" />
                      <circle cx="485" cy="180" r="2.5" fill="#4EC5E0" />
                      <circle cx="355" cy="270" r="6" fill="#0B1530" stroke="#8FD4E3" strokeWidth="2" />
                      <circle cx="355" cy="270" r="2.5" fill="#4EC5E0" />
                      <circle cx="165" cy="210" r="6" fill="#0B1530" stroke="#8FD4E3" strokeWidth="2" />
                      <circle cx="165" cy="210" r="2.5" fill="#4EC5E0" />
                    </g>
                    <path className="mm-fh-draw mm-fh-draw-d2" d="M196,132 L262,132 L295,120" stroke="url(#mm-fh-cyan-line)" strokeWidth="1.8" strokeDasharray="6 4" />
                    <path className="mm-fh-draw mm-fh-draw-d3" d="M196,174 L240,174 L274,195" stroke="url(#mm-fh-cyan-line)" strokeWidth="1.5" strokeDasharray="4 4" />
                    <g className="mm-fh-pop mm-fh-pop-d1">
                      <rect x="46" y="76" width="152" height="162" rx="12" fill="url(#mm-fh-steel-panel)" stroke="rgba(143,212,227,0.45)" strokeWidth="1.4" />
                      <rect x="64" y="98" width="66" height="6" rx="3" fill="#8FD4E3" />
                      <rect x="64" y="114" width="114" height="4" rx="2" fill="rgba(255,255,255,0.45)" />
                      <rect x="64" y="132" width="114" height="28" rx="6" fill="rgba(11,21,48,0.68)" stroke="rgba(78,197,224,0.34)" />
                      <rect x="74" y="141" width="44" height="4" rx="2" fill="#4EC5E0" />
                      <rect x="74" y="149" width="76" height="3.5" rx="1.75" fill="rgba(255,255,255,0.38)" />
                      <rect x="64" y="170" width="114" height="22" rx="6" fill="rgba(11,21,48,0.68)" stroke="rgba(143,212,227,0.24)" />
                      <circle cx="77" cy="181" r="4.5" fill="rgba(78,225,160,0.2)" stroke="#4EE1A0" strokeWidth="1.4" />
                      <rect x="88" y="179" width="58" height="4" rx="2" fill="rgba(255,255,255,0.52)" />
                      <rect x="64" y="204" width="76" height="16" rx="8" fill="#3A75B5" />
                      <text x="102" y="215.5" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="600" letterSpacing="0.5">BRIEF READY</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d3">
                      <rect x="332" y="76" width="144" height="34" rx="17" fill="rgba(11,21,48,0.88)" stroke="#4EC5E0" strokeWidth="1.2" />
                      <circle cx="352" cy="93" r="5" fill="#4EE1A0" />
                      <text x="366" y="96.5" fill="#FFFFFF" fontSize="10.5" fontFamily="ui-monospace, monospace" letterSpacing="0.4">ERP ID #MM-104</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* STAGE 02: Site Survey */}
              <article
                className={`mm-fh-stage${activeIndex === 1 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="Step 2 of 7: Site Survey"
                aria-hidden={activeIndex !== 1}
              >
                <div className="mm-fh-stage-copy">
                  <div className="mm-fh-stage-eyebrow">
                    <span className="mm-fh-stage-num">02</span>
                    <span>Site Survey</span>
                  </div>
                  <h2 className="mm-fh-stage-title">
                    <span>Precision</span>
                    <br />
                    Site Survey
                  </h2>
                  <p className="mm-fh-stage-desc">
                    Laser floor mapping eliminates costly rework by verifying spans, clear heights, slab levels, and column offsets before fabrication.
                  </p>
                  <div className="mm-fh-stage-tags">
                    <span className="mm-fh-stage-tag">3D Laser Grid</span>
                    <span className="mm-fh-stage-tag">Zero Rework Fit</span>
                  </div>
                </div>
                <div className="mm-fh-stage-visual">
                  <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
                    <path className="mm-fh-draw" d="M80,200 L270,118 L460,200 L270,282 Z" fill="rgba(11,21,48,0.6)" stroke="#4EC5E0" strokeWidth="1.8" />
                    <path className="mm-fh-draw mm-fh-draw-d1" d="M80,200 L80,108 L270,26 L460,108 L460,200 M270,26 L270,118" stroke="rgba(143,212,227,0.42)" strokeWidth="1.2" strokeDasharray="5 4" />
                    <g stroke="rgba(143,212,227,0.28)" strokeWidth="1">
                      <line x1="127" y1="179" x2="317" y2="261" />
                      <line x1="175" y1="159" x2="365" y2="241" />
                      <line x1="222" y1="138" x2="412" y2="220" />
                      <line x1="127" y1="221" x2="317" y2="139" />
                      <line x1="175" y1="241" x2="365" y2="159" />
                      <line x1="222" y1="261" x2="412" y2="179" />
                    </g>
                    <g className="mm-fh-lidar">
                      <rect x="242" y="88" width="56" height="196" fill="url(#mm-fh-lidar-grad)" />
                      <line x1="270" y1="88" x2="270" y2="284" stroke="#8FD4E3" strokeWidth="2.4" />
                      <circle cx="270" cy="186" r="5" fill="#FFFFFF" />
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d1">
                      <line x1="132" y1="216" x2="148" y2="180" stroke="#8FD4E3" strokeWidth="1.8" />
                      <line x1="164" y1="216" x2="148" y2="180" stroke="#8FD4E3" strokeWidth="1.8" />
                      <rect x="139" y="164" width="18" height="16" rx="3" fill="#1B2A6B" stroke="#4EC5E0" strokeWidth="1.5" />
                      <circle cx="148" cy="172" r="3" fill="#4EC5E0" />
                      <line x1="157" y1="172" x2="268" y2="138" stroke="#4EC5E0" strokeWidth="1.2" strokeDasharray="4 3" />
                      <line x1="157" y1="172" x2="386" y2="198" stroke="#4EC5E0" strokeWidth="1.2" strokeDasharray="4 3" />
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d2">
                      <rect x="334" y="64" width="106" height="28" rx="6" fill="rgba(11,21,48,0.9)" stroke="#4EC5E0" strokeWidth="1.2" />
                      <text x="387" y="82" textAnchor="middle" fill="#8FD4E3" fontSize="11" fontFamily="ui-monospace, monospace">SPAN: 48.0 m</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d3">
                      <rect x="358" y="246" width="108" height="28" rx="6" fill="rgba(11,21,48,0.9)" stroke="#3A75B5" strokeWidth="1.2" />
                      <text x="412" y="264" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="ui-monospace, monospace">CLEAR: 11.2 m</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d4">
                      <rect x="64" y="248" width="108" height="28" rx="6" fill="rgba(11,21,48,0.9)" stroke="#3A75B5" strokeWidth="1.2" />
                      <text x="118" y="266" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontFamily="ui-monospace, monospace">BAY: 24.5 m</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* STAGE 03: Design & Layout Approval */}
              <article
                className={`mm-fh-stage${activeIndex === 2 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="Step 3 of 7: Design and Layout Approval"
                aria-hidden={activeIndex !== 2}
              >
                <div className="mm-fh-stage-copy">
                  <div className="mm-fh-stage-eyebrow">
                    <span className="mm-fh-stage-num">03</span>
                    <span>Design &amp; Layout Approval</span>
                  </div>
                  <h2 className="mm-fh-stage-title">
                    <span>3D Design &amp;</span>
                    <br />
                    Layout Approval
                  </h2>
                  <p className="mm-fh-stage-desc">
                    EN 15512-validated CAD layouts maximize pallet positions and aisle safety—signed off with clear structural margins before cutting steel.
                  </p>
                  <div className="mm-fh-stage-tags">
                    <span className="mm-fh-stage-tag">EN 15512 Validated</span>
                    <span className="mm-fh-stage-tag">Density Optimization</span>
                  </div>
                </div>
                <div className="mm-fh-stage-visual">
                  <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
                    <polygon points="82,250 286,166 472,226 268,310" fill="rgba(58,117,181,0.12)" stroke="rgba(143,212,227,0.32)" strokeWidth="1.2" />
                    <g className="mm-fh-rise mm-fh-rise-d1">
                      <path d="M126,232 L126,98 M182,208 L182,74 M222,222 L222,88 M166,246 L166,112" stroke="#4EC5E0" strokeWidth="2" />
                      <path d="M126,196 L182,172 L222,186 L166,210 Z" fill="rgba(78,197,224,0.16)" stroke="#8FD4E3" strokeWidth="1.4" />
                      <path d="M126,150 L182,126 L222,140 L166,164 Z" fill="rgba(78,197,224,0.2)" stroke="#8FD4E3" strokeWidth="1.4" />
                      <path d="M126,104 L182,80 L222,94 L166,118 Z" fill="rgba(58,117,181,0.28)" stroke="#FFFFFF" strokeWidth="1.3" />
                    </g>
                    <g className="mm-fh-rise mm-fh-rise-d2">
                      <path d="M266,272 L266,192 M340,242 L340,162 M424,210 L424,130 M352,298 L352,218" stroke="#3A75B5" strokeWidth="2.4" />
                      <polygon points="262,192 344,158 430,186 348,220" fill="rgba(58,117,181,0.34)" stroke="#8FD4E3" strokeWidth="1.8" />
                      <path d="M262,192 L262,168 L344,134 L344,158 M344,134 L430,162 L430,186" stroke="#4EC5E0" strokeWidth="1.3" />
                      <line x1="262" y1="180" x2="344" y2="146" stroke="rgba(143,212,227,0.5)" strokeWidth="1" />
                      <line x1="344" y1="146" x2="430" y2="174" stroke="rgba(143,212,227,0.5)" strokeWidth="1" />
                    </g>
                    <g className="mm-fh-rise mm-fh-rise-d3">
                      <polygon points="318,176 344,166 364,173 338,183" fill="rgba(143,212,227,0.40)" stroke="#8FD4E3" strokeWidth="1.1" />
                      <polygon points="318,176 338,183 338,200 318,193" fill="rgba(58,117,181,0.48)" stroke="#8FD4E3" strokeWidth="1.1" />
                      <polygon points="338,183 364,173 364,190 338,200" fill="rgba(78,197,224,0.32)" stroke="#8FD4E3" strokeWidth="1.1" />
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d4">
                      <circle cx="426" cy="96" r="34" fill="rgba(11,21,48,0.92)" stroke="#4EE1A0" strokeWidth="2.4" />
                      <circle cx="426" cy="96" r="26" fill="rgba(78,225,160,0.14)" />
                      <path d="M412,96 L422,106 L442,84" stroke="#4EE1A0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                      <text x="426" y="148" textAnchor="middle" fill="#4EE1A0" fontSize="10" fontFamily="ui-monospace, monospace" fontWeight="700" letterSpacing="1.1">APPROVED</text>
                    </g>
                    <path className="mm-fh-draw mm-fh-draw-d2" d="M126,64 L222,64" stroke="#8FD4E3" strokeWidth="1.2" />
                    <text x="174" y="56" textAnchor="middle" fill="#8FD4E3" fontSize="9.5" fontFamily="ui-monospace, monospace">CAD REV 3.2</text>
                  </svg>
                </div>
              </article>

              {/* STAGE 04: Factory Manufacturing */}
              <article
                className={`mm-fh-stage${activeIndex === 3 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="Step 4 of 7: Factory Manufacturing"
                aria-hidden={activeIndex !== 3}
              >
                <div className="mm-fh-stage-copy">
                  <div className="mm-fh-stage-eyebrow">
                    <span className="mm-fh-stage-num">04</span>
                    <span>Factory Manufacturing</span>
                  </div>
                  <h2 className="mm-fh-stage-title">
                    <span>Roll-Form &amp;</span>
                    <br />
                    Powder-Coat
                  </h2>
                  <p className="mm-fh-stage-desc">
                    In-house CNC roll-forming and 70-micron powder coating deliver consistent strength and corrosion life—each batch serialized in ERP.
                  </p>
                  <div className="mm-fh-stage-tags">
                    <span className="mm-fh-stage-tag">70-Micron Finish</span>
                    <span className="mm-fh-stage-tag">ERP Batch Traceability</span>
                  </div>
                </div>
                <div className="mm-fh-stage-visual">
                  <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
                    <rect x="40" y="198" width="460" height="10" rx="5" fill="#1B2A6B" stroke="rgba(143,212,227,0.45)" strokeWidth="1.2" />
                    <rect x="52" y="170" width="436" height="22" rx="4" fill="url(#mm-fh-beam-grad)" stroke="#8FD4E3" strokeWidth="1.4" />
                    <line className="mm-fh-beam-flow" x1="60" y1="181" x2="480" y2="181" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.65" />
                    <g className="mm-fh-pop mm-fh-pop-d1">
                      <rect x="64" y="106" width="128" height="60" rx="10" fill="rgba(11,21,48,0.85)" stroke="rgba(143,212,227,0.38)" strokeWidth="1.3" />
                      <text x="128" y="123" textAnchor="middle" fill="#8FD4E3" fontSize="9" fontFamily="ui-monospace, monospace">ROLL-FORM LINE</text>
                      <g className="mm-fh-spin">
                        <circle cx="98" cy="148" r="14" fill="#1B2A6B" stroke="#4EC5E0" strokeWidth="2" />
                        <line x1="98" y1="138" x2="98" y2="158" stroke="#8FD4E3" strokeWidth="1.5" />
                      </g>
                      <g className="mm-fh-spin">
                        <circle cx="158" cy="148" r="14" fill="#1B2A6B" stroke="#4EC5E0" strokeWidth="2" />
                        <line x1="148" y1="148" x2="168" y2="148" stroke="#8FD4E3" strokeWidth="1.5" />
                      </g>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d2">
                      <rect x="220" y="72" width="132" height="94" rx="10" fill="rgba(27,42,107,0.72)" stroke="#4EC5E0" strokeWidth="1.6" />
                      <text x="286" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontFamily="ui-monospace, monospace">POWDER-COAT</text>
                      <rect x="252" y="104" width="12" height="16" rx="2" fill="#8FD4E3" />
                      <rect x="308" y="104" width="12" height="16" rx="2" fill="#8FD4E3" />
                      <polygon className="mm-fh-spray" points="258,120 232,168 284,168" fill="rgba(78,197,224,0.42)" />
                      <polygon className="mm-fh-spray" points="314,120 288,168 340,168" fill="rgba(143,212,227,0.42)" />
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d3">
                      <rect x="380" y="96" width="112" height="70" rx="10" fill="rgba(11,21,48,0.92)" stroke="#4EE1A0" strokeWidth="1.5" />
                      <text x="436" y="114" textAnchor="middle" fill="#4EE1A0" fontSize="8.5" fontFamily="ui-monospace, monospace">ERP SCAN OK</text>
                      <g fill="#FFFFFF" opacity="0.88">
                        <rect x="398" y="124" width="3" height="28" />
                        <rect x="404" y="124" width="6" height="28" />
                        <rect x="413" y="124" width="2" height="28" />
                        <rect x="419" y="124" width="5" height="28" />
                        <rect x="428" y="124" width="3" height="28" />
                        <rect x="434" y="124" width="7" height="28" />
                        <rect x="445" y="124" width="2" height="28" />
                        <rect x="451" y="124" width="4" height="28" />
                        <rect x="459" y="124" width="6" height="28" />
                        <rect x="469" y="124" width="3" height="28" />
                      </g>
                      <line className="mm-fh-erp-scan" x1="392" y1="138" x2="480" y2="138" stroke="#4EE1A0" strokeWidth="2.2" />
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d4">
                      <rect x="130" y="238" width="280" height="32" rx="16" fill="rgba(11,21,48,0.86)" stroke="rgba(143,212,227,0.34)" />
                      <circle cx="152" cy="254" r="4" fill="#4EE1A0" />
                      <text x="166" y="257.5" fill="#8FD4E3" fontSize="10" fontFamily="ui-monospace, monospace">BATCH #B-482 • QC PASSED • TRACKED</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* STAGE 05: Installation */}
              <article
                className={`mm-fh-stage${activeIndex === 4 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="Step 5 of 7: Installation"
                aria-hidden={activeIndex !== 4}
              >
                <div className="mm-fh-stage-copy">
                  <div className="mm-fh-stage-eyebrow">
                    <span className="mm-fh-stage-num">05</span>
                    <span>Installation</span>
                  </div>
                  <h2 className="mm-fh-stage-title">
                    <span>Rapid On-Site</span>
                    <br />
                    Installation
                  </h2>
                  <p className="mm-fh-stage-desc">
                    ISO 45001-certified crews anchor uprights and lock crossbeams to laser-verified plumb tolerances—bringing bays online faster with minimal disruption.
                  </p>
                  <div className="mm-fh-stage-tags">
                    <span className="mm-fh-stage-tag">Certified Anchor Fit</span>
                    <span className="mm-fh-stage-tag">Minimal Downtime</span>
                  </div>
                </div>
                <div className="mm-fh-stage-visual">
                  <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
                    <line x1="48" y1="274" x2="492" y2="274" stroke="#8FD4E3" strokeWidth="2" />
                    <g className="mm-fh-rise mm-fh-rise-d1">
                      <rect x="92" y="84" width="12" height="190" fill="#29548F" stroke="#8FD4E3" strokeWidth="1.2" />
                      <rect x="208" y="84" width="12" height="190" fill="#29548F" stroke="#8FD4E3" strokeWidth="1.2" />
                      <rect x="324" y="84" width="12" height="190" fill="#29548F" stroke="#8FD4E3" strokeWidth="1.2" />
                      <rect x="440" y="84" width="12" height="190" fill="#29548F" stroke="#8FD4E3" strokeWidth="1.2" />
                      <rect x="86" y="268" width="24" height="6" rx="1" fill="#4EC5E0" />
                      <rect x="202" y="268" width="24" height="6" rx="1" fill="#4EC5E0" />
                      <rect x="318" y="268" width="24" height="6" rx="1" fill="#4EC5E0" />
                      <rect x="434" y="268" width="24" height="6" rx="1" fill="#4EC5E0" />
                    </g>
                    <g className="mm-fh-snap mm-fh-snap-d1">
                      <rect x="104" y="220" width="104" height="10" rx="2" fill="#4EC5E0" />
                      <rect x="220" y="220" width="104" height="10" rx="2" fill="#4EC5E0" />
                      <rect x="336" y="220" width="104" height="10" rx="2" fill="#4EC5E0" />
                    </g>
                    <g className="mm-fh-snap mm-fh-snap-d2">
                      <rect x="104" y="164" width="104" height="10" rx="2" fill="#4B8FCA" />
                      <rect x="220" y="164" width="104" height="10" rx="2" fill="#4B8FCA" />
                      <rect x="336" y="164" width="104" height="10" rx="2" fill="#4B8FCA" />
                    </g>
                    <g className="mm-fh-snap mm-fh-snap-d3">
                      <rect x="104" y="108" width="104" height="10" rx="2" fill="#8FD4E3" />
                      <rect x="220" y="108" width="104" height="10" rx="2" fill="#8FD4E3" />
                      <rect x="336" y="108" width="104" height="10" rx="2" fill="#8FD4E3" />
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d4">
                      <circle cx="104" cy="169" r="5" fill="#4EE1A0" />
                      <circle cx="220" cy="169" r="5" fill="#4EE1A0" />
                      <circle cx="336" cy="169" r="5" fill="#4EE1A0" />
                      <circle cx="440" cy="169" r="5" fill="#4EE1A0" />
                    </g>
                    <line className="mm-fh-draw mm-fh-draw-d2" x1="272" y1="54" x2="272" y2="274" stroke="#4EE1A0" strokeWidth="1.2" strokeDasharray="4 4" />
                    <g className="mm-fh-pop mm-fh-pop-d5">
                      <rect x="218" y="42" width="108" height="24" rx="12" fill="rgba(11,21,48,0.9)" stroke="#4EE1A0" strokeWidth="1.1" />
                      <text x="272" y="57.5" textAnchor="middle" fill="#4EE1A0" fontSize="9" fontFamily="ui-monospace, monospace">PLUMB LOCK 0.0°</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* STAGE 06: Handover */}
              <article
                className={`mm-fh-stage${activeIndex === 5 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="Step 6 of 7: Handover"
                aria-hidden={activeIndex !== 5}
              >
                <div className="mm-fh-stage-copy">
                  <div className="mm-fh-stage-eyebrow">
                    <span className="mm-fh-stage-num">06</span>
                    <span>Handover</span>
                  </div>
                  <h2 className="mm-fh-stage-title">
                    <span>Facility</span>
                    <br />
                    Handover
                  </h2>
                  <p className="mm-fh-stage-desc">
                    Load-tested storage handed over ready for day-one operations—complete with signed load plaques, CAD as-builts, and full ERP documentation.
                  </p>
                  <div className="mm-fh-stage-tags">
                    <span className="mm-fh-stage-tag">Load-Certified</span>
                    <span className="mm-fh-stage-tag">As-Built Dossier</span>
                  </div>
                </div>
                <div className="mm-fh-stage-visual">
                  <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
                    <g className="mm-fh-pop mm-fh-pop-d1">
                      <rect x="52" y="48" width="206" height="114" rx="12" fill="url(#mm-fh-steel-panel)" stroke="rgba(143,212,227,0.45)" strokeWidth="1.4" />
                      <path d="M84,126 L84,74 M126,126 L126,74 M168,126 L168,74 M210,126 L210,74" stroke="#8FD4E3" strokeWidth="2" />
                      <line x1="84" y1="100" x2="210" y2="100" stroke="#4EC5E0" strokeWidth="2.5" />
                      <line x1="84" y1="122" x2="210" y2="122" stroke="#4EC5E0" strokeWidth="2.5" />
                      <rect x="92" y="84" width="26" height="14" rx="2" fill="rgba(78,197,224,0.42)" />
                      <rect x="134" y="84" width="26" height="14" rx="2" fill="rgba(143,212,227,0.48)" />
                      <rect x="176" y="106" width="26" height="14" rx="2" fill="rgba(58,117,181,0.58)" />
                      <text x="155" y="148" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">Heavy-Duty Pallet Racks</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d2">
                      <rect x="282" y="48" width="206" height="114" rx="12" fill="url(#mm-fh-steel-panel)" stroke="rgba(143,212,227,0.45)" strokeWidth="1.4" />
                      <line x1="316" y1="124" x2="316" y2="96" stroke="#8FD4E3" strokeWidth="2.2" />
                      <line x1="385" y1="124" x2="385" y2="96" stroke="#8FD4E3" strokeWidth="2.2" />
                      <line x1="454" y1="124" x2="454" y2="96" stroke="#8FD4E3" strokeWidth="2.2" />
                      <rect x="308" y="92" width="154" height="8" rx="2" fill="#4EC5E0" />
                      <path d="M312,92 L312,78 L458,78 L458,92" stroke="#8FD4E3" strokeWidth="1.4" />
                      <text x="385" y="148" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">Structural Mezzanines</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d3">
                      <rect x="52" y="182" width="206" height="114" rx="12" fill="url(#mm-fh-steel-panel)" stroke="rgba(143,212,227,0.45)" strokeWidth="1.4" />
                      <rect x="96" y="206" width="118" height="54" rx="3" stroke="#8FD4E3" strokeWidth="1.8" />
                      <line x1="96" y1="224" x2="214" y2="224" stroke="#4EC5E0" strokeWidth="1.8" />
                      <line x1="96" y1="242" x2="214" y2="242" stroke="#4EC5E0" strokeWidth="1.8" />
                      <rect x="108" y="211" width="18" height="10" rx="1" fill="#8FD4E3" opacity="0.6" />
                      <rect x="134" y="229" width="22" height="10" rx="1" fill="#4EC5E0" opacity="0.65" />
                      <rect x="176" y="246" width="26" height="10" rx="1" fill="#3A75B5" opacity="0.8" />
                      <text x="155" y="282" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">Industrial Shelving</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d4">
                      <rect x="282" y="182" width="206" height="114" rx="12" fill="url(#mm-fh-steel-panel)" stroke="rgba(143,212,227,0.45)" strokeWidth="1.4" />
                      <rect x="322" y="232" width="126" height="7" rx="2" fill="#8FD4E3" />
                      <rect x="330" y="239" width="32" height="22" rx="2" fill="rgba(78,197,224,0.28)" stroke="#4EC5E0" strokeWidth="1.2" />
                      <rect x="408" y="239" width="32" height="22" rx="2" fill="rgba(78,197,224,0.28)" stroke="#4EC5E0" strokeWidth="1.2" />
                      <path d="M366,232 L366,214 M366,214 L382,214 L382,220" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
                      <rect x="394" y="216" width="14" height="16" rx="2" fill="rgba(143,212,227,0.5)" />
                      <text x="385" y="282" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="600">Laboratory Furniture</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* STAGE 07: After-Sales Support */}
              <article
                className={`mm-fh-stage${activeIndex === 6 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="Step 7 of 7: After-Sales Support"
                aria-hidden={activeIndex !== 6}
              >
                <div className="mm-fh-stage-copy">
                  <div className="mm-fh-stage-eyebrow">
                    <span className="mm-fh-stage-num">07</span>
                    <span>After-Sales Support</span>
                  </div>
                  <h2 className="mm-fh-stage-title">
                    <span>After-Sales</span>
                    <br />
                    Support
                  </h2>
                  <p className="mm-fh-stage-desc">
                    Protect uptime and asset life with scheduled safety audits, OEM spare parts, ERP warranty records, and rapid engineering response.
                  </p>
                  <div className="mm-fh-stage-tags">
                    <span className="mm-fh-stage-tag">Safety Audits</span>
                    <span className="mm-fh-stage-tag">OEM Spare Parts</span>
                  </div>
                </div>
                <div className="mm-fh-stage-visual">
                  <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
                    <circle className="mm-fh-shield" cx="270" cy="170" r="108" stroke="#4EC5E0" strokeWidth="2" />
                    <circle className="mm-fh-shield mm-fh-shield-2" cx="270" cy="170" r="108" stroke="#8FD4E3" strokeWidth="1.5" />
                    <circle cx="270" cy="170" r="118" stroke="rgba(143,212,227,0.22)" strokeWidth="1.2" strokeDasharray="6 6" />
                    <g className="mm-fh-pop mm-fh-pop-d1">
                      <path d="M270,92 L328,116 L328,176 C328,214 302,240 270,254 C238,240 212,214 212,176 L212,116 Z" fill="url(#mm-fh-steel-panel)" stroke="#4EC5E0" strokeWidth="2.6" />
                      <path d="M270,110 L314,128 L314,174 C314,203 295,223 270,235 C245,223 226,203 226,174 L226,128 Z" fill="rgba(78,197,224,0.12)" stroke="rgba(143,212,227,0.4)" strokeWidth="1.2" />
                      <path d="M248,174 L264,190 L294,154" stroke="#4EE1A0" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d2">
                      <rect x="64" y="102" width="114" height="32" rx="16" fill="rgba(11,21,48,0.9)" stroke="rgba(143,212,227,0.42)" />
                      <circle cx="82" cy="118" r="4" fill="#4EE1A0" />
                      <text x="94" y="121.5" fill="#FFFFFF" fontSize="10" fontWeight="600">Safety Audit</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d3">
                      <rect x="362" y="102" width="122" height="32" rx="16" fill="rgba(11,21,48,0.9)" stroke="rgba(143,212,227,0.42)" />
                      <circle cx="380" cy="118" r="4" fill="#4EC5E0" />
                      <text x="392" y="121.5" fill="#FFFFFF" fontSize="10" fontWeight="600">Spare Parts</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d4">
                      <rect x="64" y="210" width="114" height="32" rx="16" fill="rgba(11,21,48,0.9)" stroke="rgba(143,212,227,0.42)" />
                      <circle cx="82" cy="226" r="4" fill="#4EC5E0" />
                      <text x="94" y="229.5" fill="#FFFFFF" fontSize="10" fontWeight="600">ERP Warranty</text>
                    </g>
                    <g className="mm-fh-pop mm-fh-pop-d5">
                      <rect x="362" y="210" width="122" height="32" rx="16" fill="rgba(11,21,48,0.9)" stroke="rgba(143,212,227,0.42)" />
                      <circle cx="380" cy="226" r="4" fill="#4EE1A0" />
                      <text x="392" y="229.5" fill="#FFFFFF" fontSize="10" fontWeight="600">Rapid Care</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* STAGE 08: Closing Official MinMax Family Logo Lockup (Exact SVG Verbatim) */}
              <article
                className={`mm-fh-stage mm-fh-lockup${activeIndex === 7 ? ' is-active' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label="MinMax Family Closing Lockup"
                aria-hidden={activeIndex !== 7}
                style={{ display: 'flex' }}
              >
                <div className="mm-fh-lockup-wrap">
                  <svg className="mm-fh-lockup-arc" viewBox="0 0 580 310" fill="none" aria-hidden="true">
                    <ellipse className="mm-fh-arc-main" cx="290" cy="155" rx="276" ry="142" stroke="#4EC5E0" strokeWidth="2.2" />
                    <ellipse className="mm-fh-arc-echo" cx="290" cy="155" rx="284" ry="148" stroke="#8FD4E3" strokeWidth="1" />
                  </svg>
                  <svg className="mm-fh-lockup-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 244" role="img" aria-label="MinMax Rack Industry Ltd.">
                    <g transform="translate(4, 4) scale(2)">
                      <ellipse cx="120" cy="59" rx="119.2" ry="58.2" fill="url(#mm-fh-outer-ring)" />
                      <g clipPath="url(#mm-fh-inner-clip)">
                        <rect x="0" y="0" width="240" height="118" fill="#9CD9E7" />
                        <ellipse cx="114.2" cy="59" rx="101.2" ry="49.2" fill="#FFFFFF" />
                        <ellipse cx="106.8" cy="59" rx="92.8" ry="46.8" fill="url(#mm-fh-inner-body)" />
                      </g>
                      <use href="#mm-fh-wordmark" fill="#FFFFFF" />
                    </g>
                  </svg>
                </div>
                <h2 className="mm-fh-lockup-family">MinMax Family</h2>
                <p className="mm-fh-lockup-tagline">
                  Design • Roll-Form • Powder-Coat • Install &nbsp;|&nbsp; End-to-End ERP Traceability
                </p>
                <div className="mm-fh-lockup-domain">minmax.com.bd</div>
              </article>
            </div>
          </div>
        </div>

        {/* Full-Width Symmetric 7-Step Progress Rail Spanning Underneath BOTH Columns (NO trailing logo button) */}
        <nav className="mt-5" aria-label="Process steps timeline" data-testid="hero-full-width-rail">
          <div className="mm-fh-rail">
            {STAGES.slice(0, 7).map((stage) => {
              const isActive = activeIndex === stage.index;
              const isDone = activeIndex > stage.index || activeIndex === 7;
              return (
                <button
                  key={stage.index}
                  type="button"
                  onClick={() => jumpToStage(stage.index)}
                  aria-current={isActive ? 'step' : undefined}
                  aria-label={stage.ariaLabel}
                  className={`mm-fh-step-btn${isActive ? ' is-active' : ''}${isDone && !isActive ? ' is-done' : ''}`}
                >
                  <span className="mm-fh-step-meta">
                    <span className="mm-fh-step-idx">{`0${stage.index + 1}`}</span>
                    <span className="mm-fh-step-name">{stage.shortLabel}</span>
                  </span>
                  <span className="mm-fh-step-track">
                    <span
                      ref={(el) => {
                        fillRefs.current[stage.index] = el;
                      }}
                      className="mm-fh-step-fill"
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom Footer Bar Directly Below Full-Width Rail */}
        <div className="mt-5 pt-4 border-t border-[var(--mm-fh-divider)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-[var(--mm-fh-subtle)]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Factory className="w-3.5 h-3.5 text-[var(--mm-fh-ice)] shrink-0" aria-hidden="true" />
                <span>In-House CNC Fabrication</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Layers className="w-3.5 h-3.5 text-[var(--mm-fh-ice)] shrink-0" aria-hidden="true" />
                <span>70-Micron Powder Coating</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>EN 15512 Load Tested</span>
              </span>
            </div>
            <p className="text-xs text-[var(--mm-fh-muted)] leading-snug">
              {locationText} • {isoText}
            </p>
          </div>

          <div
            data-testid="hero-bottom-right-ctas"
            className="grid grid-cols-1 sm:flex sm:flex-row sm:flex-nowrap items-stretch sm:items-center lg:justify-end gap-2.5 sm:gap-3 shrink-0 w-full sm:w-auto"
          >
            <button
              type="button"
              data-testid="home-hero-primary-cta"
              onClick={onPrimaryCta}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-md text-white shadow-sm shadow-[#282A75]/20 dark:shadow-black/30 transition-all hover:opacity-95 whitespace-nowrap cursor-pointer"
              style={{ backgroundColor: 'var(--mm-fh-accent)' }}
            >
              <Sliders className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{primaryCtaLabel}</span>
            </button>
            <button
              type="button"
              data-testid="home-hero-secondary-cta"
              onClick={onSecondaryCta}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium rounded-md border text-[var(--mm-fh-ink)] transition-colors whitespace-nowrap cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--mm-fh-secondary-bg)',
                borderColor: 'var(--mm-fh-secondary-border)',
              }}
            >
              <span>{secondaryCtaLabel}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
