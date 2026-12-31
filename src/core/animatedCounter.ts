export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function easeOutCubic(progress: number): number {
  const t = clampUnit(progress);
  return 1 - Math.pow(1 - t, 3);
}

export function interpolateCounterValue(start: number, target: number, progress: number): number {
  const safeStart = Number.isFinite(start) ? start : 0;
  const safeTarget = Number.isFinite(target) ? target : 0;
  const eased = easeOutCubic(progress);
  return safeStart + (safeTarget - safeStart) * eased;
}

export interface CounterFormatOptions {
  decimals?: number;
  prefix?: string;
  suffix?: string;
  useGrouping?: boolean;
}

export function formatCounterDisplay(value: number, options: CounterFormatOptions = {}): string {
  const { decimals = 0, prefix = '', suffix = '', useGrouping = true } = options;
  const safeVal = Number.isFinite(value) ? value : 0;
  const safeDecimals = Math.max(0, Math.min(4, Math.floor(decimals)));
  const normalized = safeDecimals === 0 ? Math.round(safeVal) : Number(safeVal.toFixed(safeDecimals));
  const formatted = useGrouping
    ? normalized.toLocaleString('en-US', {
        minimumFractionDigits: safeDecimals,
        maximumFractionDigits: safeDecimals,
      })
    : normalized.toFixed(safeDecimals);
  return `${prefix}${formatted}${suffix}`;
}
