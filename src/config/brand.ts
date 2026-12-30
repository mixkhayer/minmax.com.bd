import { BrandKitConfig, ThemeMode } from '../core/types';

export interface SampledBrandSwatch {
  token: string;
  label: string;
  hex: string;
  rgb: string;
  hsl: string;
  origin: string;
}

export const SAMPLED_LOGO_SWATCHES: SampledBrandSwatch[] = [
  {
    token: '--brand-deep',
    label: 'Deep Navy (Primary Brand Anchor)',
    hex: '#1E3A8A',
    rgb: 'rgb(30, 58, 138)',
    hsl: 'hsl(224, 64%, 33%)',
    origin: 'Core industrial brand navy for headings, CTAs, and active states',
  },
  {
    token: '--brand-primary',
    label: 'Deep Navy (Primary Interactive)',
    hex: '#1E3A8A',
    rgb: 'rgb(30, 58, 138)',
    hsl: 'hsl(224, 64%, 33%)',
    origin: 'High-contrast WCAG AA primary surface and button color',
  },
  {
    token: '--brand-bright',
    label: 'Steel Blue (Accent & Focus Ring)',
    hex: '#3B82F6',
    rgb: 'rgb(59, 130, 246)',
    hsl: 'hsl(217, 91%, 60%)',
    origin: 'Interactive highlights, progress bars, and keyboard focus rings',
  },
  {
    token: '--brand-light',
    label: 'Ice Cyan (Dark-Mode Interactive & Tint)',
    hex: '#BAE6FD',
    rgb: 'rgb(186, 230, 253)',
    hsl: 'hsl(200, 95%, 86%)',
    origin: 'High-contrast dark-mode links and subtle light highlight accents',
  },
  {
    token: '--brand-white',
    label: 'Crisp White (Wordmark & Inner Rim)',
    hex: '#FFFFFF',
    rgb: 'rgb(255, 255, 255)',
    hsl: 'hsl(0, 0%, 100%)',
    origin: '"MinMax" lettering & inner white ring crescent',
  },
];

export const LOGO_BRAND_ASSETS = {
  lightFullSvg: '/brand/logo-full.svg',
  darkFullSvg: '/brand/logo-dark-mode.svg',
  monoWhiteSvg: '/brand/logo-mono-white.svg',
  monoDarkSvg: '/brand/logo-mono-dark.svg',
  faviconSvg: '/brand/favicon-full-badge.svg',
  faviconFullBadgeSvg: '/brand/favicon-full-badge.svg',
  raster1xPng: '/brand/logo-full@1x.png',
  raster2xPng: '/brand/logo-full@2x.png',
  raster3xPng: '/brand/logo-full@3x.png',
  raster1xWebp: '/brand/logo-full@1x.webp',
  raster2xWebp: '/brand/logo-full@2x.webp',
  raster3xWebp: '/brand/logo-full@3x.webp',
  ogSharePng: '/brand/og-share.png',
  sourceOriginalWebp: '/assets/aistudio/minmax-logo-240_39bcc1d6.webp',
  aspectRatio: '488 / 244',
  intrinsicWidth: 488,
  intrinsicHeight: 244,
};

export const DEFAULT_LOGO_PALETTE: BrandKitConfig['colors'] = {
  primary: '#1E3A8A',   // Deep Navy (8.6:1+ contrast with white text)
  secondary: '#1E3A8A', // Deep Navy secondary anchor
  accent: '#1E3A8A',    // Deep Navy emphasis CTA
  neutral: '#0A1020',   // Deep midnight navy neutral
  success: '#15803D',   // Distinct WCAG AA emerald green
  warning: '#B45309',   // Distinct WCAG AA industrial amber
  danger: '#B91C1C',    // Distinct WCAG AA safety crimson
};

export const BRAND_BLUE_SCALE: Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900, string> = {
  50: '#F0F9FF',
  100: '#E0F2FE',
  200: '#BAE6FD', // Ice Cyan
  300: '#BAE6FD', // Ice Cyan highlight
  400: '#3B82F6', // Steel Blue
  500: '#1E3A8A', // Deep Navy
  600: '#1E3A8A',
  700: '#172554',
  800: '#10192E',
  900: '#090F1E',
};

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 55, g: 95, b: 156 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

export function hexToRgbString(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${r}, ${g}, ${b})`;
}

export function hexToHslString(hex: string): string {
  const { r: r0, g: g0, b: b0 } = hexToRgb(hex);
  const r = r0 / 255;
  const g = g0 / 255;
  const b = b0 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface WcagContrastAuditRow {
  pairName: string;
  theme: 'light' | 'dark' | 'both';
  foreground: string;
  background: string;
  ratio: number;
  passNormalAA: boolean;
  passLargeOrUiAA: boolean;
}

export function computeWcagContrastPairs(colors: BrandKitConfig['colors']): WcagContrastAuditRow[] {
  const darkLink = '#9CD9E7';
  const pairs: Array<{ name: string; theme: 'light' | 'dark' | 'both'; fg: string; bg: string }> = [
    { name: 'Body text on Light canvas', theme: 'light', fg: '#0F172A', bg: '#FFFFFF' },
    { name: 'Muted text on Light surface', theme: 'light', fg: '#334155', bg: '#F8FAFC' },
    { name: 'Primary link / heading on Light white', theme: 'light', fg: colors.primary, bg: '#FFFFFF' },
    { name: 'Secondary deep navy on Light surface', theme: 'light', fg: colors.secondary, bg: '#F8FAFC' },
    { name: 'Primary CTA button text', theme: 'both', fg: '#FFFFFF', bg: colors.primary },
    { name: 'Accent Quote CTA button text', theme: 'both', fg: '#FFFFFF', bg: colors.accent },
    { name: 'Success badge text on Light', theme: 'light', fg: colors.success, bg: '#FFFFFF' },
    { name: 'Body text on Dark canvas', theme: 'dark', fg: '#F8FAFC', bg: '#10192E' },
    { name: 'Secondary text on Dark card', theme: 'dark', fg: '#CBD5E1', bg: '#16233E' },
    { name: 'Interactive swoosh blue on Dark canvas', theme: 'dark', fg: darkLink, bg: '#090F1E' },
    { name: 'Dark logo outer bright arc vs Dark card (#10192E)', theme: 'dark', fg: '#498FCC', bg: '#10192E' },
    { name: 'Dark logo outer rim vs Deep Midnight Sidebar (#090F1E)', theme: 'dark', fg: '#92A0B8', bg: '#090F1E' },
  ];

  return pairs.map((p) => {
    const ratio = Number(contrastRatio(p.fg, p.bg).toFixed(2));
    return {
      pairName: p.name,
      theme: p.theme,
      foreground: p.fg,
      background: p.bg,
      ratio,
      passNormalAA: ratio >= 4.5,
      passLargeOrUiAA: ratio >= 3.0,
    };
  });
}

export function applyBrandCssVariables(colors: BrandKitConfig['colors'], theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  // Normalize legacy default royal blue (#375F9C) to the standardized Deep Navy (#1E3A8A)
  const resolvedPrimary = colors.primary?.toUpperCase() === '#375F9C' ? '#1E3A8A' : (colors.primary || '#1E3A8A');
  const resolvedAccent = colors.accent?.toUpperCase() === '#282A75' ? '#1E3A8A' : (colors.accent || '#1E3A8A');
  const primaryHover = mixHex(resolvedPrimary, '#0A1020', 0.25);
  const accentHover = mixHex(resolvedAccent, '#0A1020', 0.25);
  const primaryTintLight = '#E0F2FE';
  const primaryTintDark = '#162442';

  root.style.setProperty('--brand-deep', '#1E3A8A');
  root.style.setProperty('--brand-primary', resolvedPrimary);
  root.style.setProperty('--brand-primary-hover', primaryHover);
  root.style.setProperty('--brand-bright', '#3B82F6');
  root.style.setProperty('--brand-light', '#BAE6FD');
  root.style.setProperty('--brand-secondary', colors.secondary?.toUpperCase() === '#282A75' ? '#1E3A8A' : colors.secondary);
  root.style.setProperty('--brand-accent', resolvedAccent);
  root.style.setProperty('--brand-accent-hover', accentHover);
  root.style.setProperty('--brand-success', colors.success);
  root.style.setProperty('--brand-warning', colors.warning);
  root.style.setProperty('--brand-danger', colors.danger);

  if (theme === 'dark') {
    root.style.setProperty('--brand-interactive', '#BAE6FD');
    root.style.setProperty('--brand-tint', primaryTintDark);
    root.style.setProperty('--surface-canvas', '#090F1E');
    root.style.setProperty('--surface-sidebar', '#090F1E');
    root.style.setProperty('--surface-card', '#10192E');
    root.style.setProperty('--surface-elevated', '#16233E');
    root.style.setProperty('--border-subtle', '#223357');
    root.style.setProperty('--text-primary', '#F8FAFC');
    root.style.setProperty('--text-secondary', '#CBD5E1');
  } else {
    root.style.setProperty('--brand-interactive', resolvedPrimary);
    root.style.setProperty('--brand-tint', primaryTintLight);
    root.style.setProperty('--surface-canvas', '#F4F8FC');
    root.style.setProperty('--surface-sidebar', '#F4F8FC');
    root.style.setProperty('--surface-card', '#FFFFFF');
    root.style.setProperty('--surface-elevated', '#EAF2FA');
    root.style.setProperty('--border-subtle', '#D5E2F1');
    root.style.setProperty('--text-primary', '#0F172A');
    root.style.setProperty('--text-secondary', '#334155');
  }
}
