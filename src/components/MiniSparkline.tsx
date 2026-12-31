import React, { useId, useState } from 'react';
import type { SparklinePoint } from '../core/employeeDirectoryMetrics';

interface MiniSparklineProps {
  points: SparklinePoint[];
  stroke?: string;
  fill?: string;
  width?: number;
  height?: number;
  ariaLabel: string;
  testId?: string;
  mode?: 'line' | 'bar';
  min?: number;
  max?: number;
}

/**
 * Lightweight, zero-dependency SVG sparkline for Employee Directory KPI cards.
 * Supports smooth entrance animations, interactive hover/focus tooltips, null gaps,
 * single-point series, and flat constant series.
 */
export const MiniSparkline: React.FC<MiniSparklineProps> = ({
  points,
  stroke = '#3B82F6',
  fill = '#BAE6FD',
  width = 112,
  height = 32,
  ariaLabel,
  testId,
  mode = 'line',
  min: forcedMin,
  max: forcedMax,
}) => {
  const gradId = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const padX = 4;
  const padY = 4;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);

  const numericValues = points
    .map((p) => p.value)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (numericValues.length === 0) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        data-testid={testId}
        className="shrink-0 overflow-visible"
      >
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          stroke="currentColor"
          strokeWidth={1.25}
          strokeDasharray="3 3"
          className="text-slate-300 dark:text-slate-700"
        />
      </svg>
    );
  }

  const rawMin = forcedMin !== undefined ? forcedMin : Math.min(...numericValues);
  const rawMax = forcedMax !== undefined ? forcedMax : Math.max(...numericValues);
  const span = rawMax - rawMin;

  const yFor = (val: number): number => {
    if (span <= 0) return padY + innerH / 2;
    const ratio = (val - rawMin) / span;
    return padY + innerH - ratio * innerH;
  };

  const renderTooltip = (point: SparklinePoint, anchorX: number) => {
    // Clamp horizontal anchor slightly inside bounds while keeping pointer centered when possible
    const pct = Math.max(16, Math.min(84, (anchorX / width) * 100));
    const caretOffset = Math.max(-36, Math.min(36, ((anchorX / width) * 100 - pct) * (width / 100)));
    return (
      <div
        role="tooltip"
        data-testid={testId ? `${testId}-tooltip` : 'sparkline-tooltip'}
        style={{ left: `${pct}%` }}
        className="mm-spark-tooltip pointer-events-none absolute -top-9 z-30 -translate-x-1/2 whitespace-nowrap rounded-md border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[10px] font-mono tabular-nums font-semibold tracking-tight text-white shadow-lg dark:border-slate-600 dark:bg-slate-800"
      >
        <span className="tabular-nums">{point.detail}</span>
        <span
          aria-hidden="true"
          style={{ transform: `translateX(calc(-50% + ${caretOffset.toFixed(1)}px))` }}
          className="absolute left-1/2 -bottom-1 h-0 w-0 border-x-4 border-t-4 border-x-transparent border-t-slate-900 dark:border-t-slate-800"
        />
      </div>
    );
  };

  if (mode === 'bar') {
    const count = Math.max(1, points.length);
    const gap = 3;
    const barW = Math.max(4, (innerW - gap * (count - 1)) / count);
    const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;
    const activeX =
      hoveredIdx !== null ? padX + hoveredIdx * (barW + gap) + barW / 2 : width / 2;

    return (
      <div
        className="relative inline-flex shrink-0 items-center"
        onMouseLeave={() => setHoveredIdx(null)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setHoveredIdx(null);
        }}
      >
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          data-testid={testId}
          className="shrink-0 overflow-visible"
        >
          {points.map((pt, idx) => {
            const val = pt.value ?? 0;
            const barRatio = rawMax > 0 ? Math.max(0.08, Math.min(1, val / rawMax)) : 0.08;
            const h = pt.value === null ? 2 : Math.max(3, barRatio * innerH);
            const x = padX + idx * (barW + gap);
            const y = padY + innerH - h;
            const isActive = hoveredIdx === idx;
            const baseOpacity = 0.35 + 0.65 * (idx / Math.max(1, count - 1));
            return (
              <g
                key={`${pt.label}-${idx}`}
                className="cursor-pointer outline-none"
                tabIndex={0}
                aria-label={pt.detail}
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
              >
                {/* Wider transparent hit zone for easy hover */}
                <rect x={x - 1.5} y={0} width={barW + 3} height={height} fill="transparent" />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={2}
                  fill={pt.value === null ? 'rgba(148,163,184,0.35)' : stroke}
                  fillOpacity={isActive ? 1 : baseOpacity}
                  style={{ animationDelay: `${idx * 65}ms` }}
                  className="mm-spark-bar transition-[fill-opacity,filter] duration-150"
                >
                  <title>{pt.detail}</title>
                </rect>
              </g>
            );
          })}
        </svg>
        {activePoint && renderTooltip(activePoint, activeX)}
      </div>
    );
  }

  const stepX = points.length > 1 ? innerW / (points.length - 1) : 0;
  const coords = points.map((pt, idx) => ({
    pt,
    idx,
    x: points.length > 1 ? padX + idx * stepX : width / 2,
    y: pt.value !== null ? yFor(pt.value) : null,
  }));

  const validCoords = coords.filter(
    (c): c is { pt: SparklinePoint; idx: number; x: number; y: number } => c.y !== null
  );
  const linePath = validCoords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const firstValid = validCoords[0];
  const lastValid = validCoords[validCoords.length - 1];
  const areaPath =
    validCoords.length >= 2
      ? `${linePath} L${lastValid.x.toFixed(1)},${(padY + innerH).toFixed(1)} L${firstValid.x.toFixed(1)},${(padY + innerH).toFixed(1)} Z`
      : '';

  const hoveredCoord = hoveredIdx !== null ? coords[hoveredIdx] : null;
  const hitWidth = points.length > 1 ? Math.max(8, stepX) : width;

  return (
    <div
      className="relative inline-flex shrink-0 items-center"
      onMouseLeave={() => setHoveredIdx(null)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setHoveredIdx(null);
      }}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        data-testid={testId}
        className="shrink-0 overflow-visible"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fill} stopOpacity={0.55} />
            <stop offset="100%" stopColor={fill} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        {areaPath && (
          <path d={areaPath} fill={`url(#${gradId})`} className="mm-spark-area" />
        )}
        {validCoords.length >= 2 && (
          <path
            d={linePath}
            pathLength={1}
            fill="none"
            stroke={stroke}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mm-spark-line"
          />
        )}
        {hoveredCoord && (
          <line
            x1={hoveredCoord.x}
            y1={padY - 2}
            x2={hoveredCoord.x}
            y2={padY + innerH + 2}
            stroke={stroke}
            strokeOpacity={0.4}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
        )}
        {validCoords.map((c, validIdx) => {
          const isLast = validIdx === validCoords.length - 1;
          const isHovered = hoveredIdx === c.idx;
          return (
            <circle
              key={`${c.pt.label}-${c.idx}`}
              cx={c.x}
              cy={c.y}
              r={isHovered ? 3.5 : isLast ? 2.75 : 1.5}
              fill={isHovered || isLast ? stroke : 'white'}
              stroke={isHovered ? 'white' : stroke}
              strokeWidth={isHovered ? 1.5 : isLast ? 1 : 1.25}
              style={{ animationDelay: `${180 + validIdx * 55}ms` }}
              className="mm-spark-dot transition-[r,fill,stroke] duration-150"
            />
          );
        })}
        {/* Invisible interactive hit columns for smooth hover & keyboard focus across all points */}
        {coords.map((c) => (
          <rect
            key={`hit-${c.pt.label}-${c.idx}`}
            x={Math.max(0, c.x - hitWidth / 2)}
            y={0}
            width={Math.min(width, hitWidth)}
            height={height}
            fill="transparent"
            className="cursor-pointer outline-none"
            tabIndex={0}
            aria-label={c.pt.detail}
            onMouseEnter={() => setHoveredIdx(c.idx)}
            onFocus={() => setHoveredIdx(c.idx)}
            onBlur={() => setHoveredIdx(null)}
          >
            <title>{c.pt.detail}</title>
          </rect>
        ))}
      </svg>
      {hoveredCoord && renderTooltip(hoveredCoord.pt, hoveredCoord.x)}
    </div>
  );
};

