import React, { useEffect, useRef, useState } from 'react';
import { CurrencyCode, ExchangeRate } from '../core/types';
import { formatMoney } from '../core/currency';
import {
  formatCounterDisplay,
  interpolateCounterValue,
} from '../core/animatedCounter';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly interpolates a numeric metric from its previous displayed value to
 * `target` using an ease-out cubic curve via requestAnimationFrame.
 * Honors `prefers-reduced-motion: reduce` by snapping immediately to `target`.
 */
export function useAnimatedNumber(target: number, durationMs = 680): number {
  const safeTarget = Number.isFinite(target) ? target : 0;
  const [display, setDisplay] = useState<number>(() =>
    typeof window === 'undefined' || prefersReducedMotion() ? safeTarget : 0
  );
  const currentRef = useRef<number>(
    typeof window === 'undefined' || prefersReducedMotion() ? safeTarget : 0
  );

  useEffect(() => {
    currentRef.current = display;
  }, [display]);

  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion() || durationMs <= 0) {
      currentRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    const startVal = currentRef.current;
    if (startVal === safeTarget) {
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const next = interpolateCounterValue(startVal, safeTarget, progress);
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplay(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [safeTarget, durationMs]);

  return display;
}

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  useGrouping?: boolean;
  format?: (val: number) => string;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  durationMs = 680,
  decimals = 0,
  prefix = '',
  suffix = '',
  useGrouping = true,
  format,
  className = '',
}) => {
  const animated = useAnimatedNumber(value, durationMs);
  const text = format
    ? format(animated)
    : formatCounterDisplay(animated, { decimals, prefix, suffix, useGrouping });

  if (!className) {
    return <span className="tabular-nums">{text}</span>;
  }
  return <span className={`tabular-nums ${className}`}>{text}</span>;
};

interface AnimatedMoneyCounterProps {
  amountBdt: number;
  currency: CurrencyCode;
  exchangeRates?: ExchangeRate[];
  durationMs?: number;
  showPlusWhenPositive?: boolean;
  className?: string;
}

export const AnimatedMoneyCounter: React.FC<AnimatedMoneyCounterProps> = ({
  amountBdt,
  currency,
  exchangeRates,
  durationMs = 760,
  showPlusWhenPositive = false,
  className = '',
}) => {
  const animated = useAnimatedNumber(amountBdt, durationMs);
  const roundedForFormat = Math.abs(animated - amountBdt) < 0.01 ? amountBdt : animated;
  const formatted = formatMoney(roundedForFormat, currency, exchangeRates);
  const prefix = showPlusWhenPositive && amountBdt > 0 ? '+' : '';
  const text = `${prefix}${formatted}`;

  if (!className) {
    return <span className="tabular-nums">{text}</span>;
  }
  return <span className={`tabular-nums ${className}`}>{text}</span>;
};
