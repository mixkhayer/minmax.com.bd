import React from 'react';
import { LOGO_BRAND_ASSETS } from '../config/brand';

interface BrandedSplashProps {
  /** Compact variant for inline Suspense boundaries inside the ERP shell */
  compact?: boolean;
}

/**
 * Full-brand logo splash screen displayed during initial landing, refresh,
 * and lazy module transitions. Shows only the official MinMax Family logo
 * with a subtle hairline shimmer bar (zero noisy loading copy).
 */
export const BrandedSplash: React.FC<BrandedSplashProps> = ({ compact = false }) => {
  return (
    <div
      role="status"
      aria-label="MinMax Family"
      className={`${
        compact ? 'min-h-[50vh]' : 'min-h-screen'
      } w-full bg-[var(--surface-canvas)] flex flex-col items-center justify-center p-6 select-none`}
    >
      <div className="flex flex-col items-center gap-5">
        <img
          src={LOGO_BRAND_ASSETS.lightFullSvg}
          alt="MinMax Family"
          width={220}
          height={110}
          fetchPriority="high"
          decoding="sync"
          className="block dark:hidden w-[180px] sm:w-[220px] h-auto aspect-[2/1] object-contain"
        />
        <img
          src={LOGO_BRAND_ASSETS.darkFullSvg}
          alt="MinMax Family"
          width={220}
          height={110}
          fetchPriority="high"
          decoding="sync"
          className="hidden dark:block w-[180px] sm:w-[220px] h-auto aspect-[2/1] object-contain"
        />
        <div
          aria-hidden="true"
          className="w-36 h-[3px] rounded-full overflow-hidden bg-[var(--border-subtle)] relative"
        >
          <div className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-[var(--brand-primary)] dark:bg-[#9CD9E7] animate-pulse" />
        </div>
      </div>
    </div>
  );
};
