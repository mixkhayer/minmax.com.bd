import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { computeScrollControlState, ScrollControlState } from '../lib/scrollHelper';

interface ScrollUpDownControlProps {
  routeKey?: string;
}

export const ScrollUpDownControl: React.FC<ScrollUpDownControlProps> = ({ routeKey }) => {
  const [scrollState, setScrollState] = useState<ScrollControlState>({
    showControl: false,
    direction: 'down',
    progressPercent: 0,
  });

  const recompute = useCallback(() => {
    const doc = document.documentElement;
    const body = document.body;
    const scrollHeight = Math.max(doc?.scrollHeight ?? 0, body?.scrollHeight ?? 0);
    setScrollState(
      computeScrollControlState(
        window.scrollY || window.pageYOffset || 0,
        window.innerHeight || 900,
        scrollHeight
      )
    );
  }, []);

  useEffect(() => {
    recompute();
    const onScroll = () => recompute();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    const observer =
      typeof ResizeObserver !== 'undefined' && document.body
        ? new ResizeObserver(() => recompute())
        : null;
    if (observer && document.body) {
      observer.observe(document.body);
    }
    const timer = window.setTimeout(recompute, 150);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer?.disconnect();
      window.clearTimeout(timer);
    };
  }, [recompute, routeKey]);

  if (!scrollState.showControl) return null;

  const isUp = scrollState.direction === 'up';

  const handleClick = () => {
    const doc = document.documentElement;
    const targetTop = isUp ? 0 : Math.max(0, doc.scrollHeight - window.innerHeight);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      data-testid="scroll-up-down-btn"
      data-direction={scrollState.direction}
      onClick={handleClick}
      aria-label={isUp ? 'Scroll to top' : 'Scroll to bottom'}
      title={isUp ? 'Scroll to top' : 'Scroll to bottom'}
      className="fixed right-3.5 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:right-4 lg:bottom-6 z-40 h-10 w-10 lg:h-11 lg:w-11 rounded-full border border-slate-300/80 dark:border-slate-700 bg-white/95 dark:bg-[#10192E]/95 text-slate-800 dark:text-slate-100 shadow-lg hover:bg-[var(--brand-primary)] hover:text-white hover:border-[var(--brand-primary)] transition-all duration-150 flex items-center justify-center no-print print:hidden"
    >
      {isUp ? (
        <ArrowUp className="w-5 h-5" aria-hidden="true" />
      ) : (
        <ArrowDown className="w-5 h-5" aria-hidden="true" />
      )}
    </button>
  );
};
