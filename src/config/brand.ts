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
    label: 'Deep Navy (Logo Left Body & Right Ring)',
    hex: '#282A75',
    rgb: 'rgb(40, 42, 117)',
    hsl: 'hsl(238, 49%, 31%)',
    origin: 'Inner oval left gradient & outer ring right arc',
  },
  {
    token: '--brand-primary',
    label: 'Royal Blue (Logo Center Body & Ring Mid)',
    hex: '#375F9C',
    rgb: 'rgb(55, 95, 156)',
    hsl: 'hsl(216, 48%, 41%)',
    origin: 'Core gradient center & upper/lower outer ring',
  },
  {
    token: '--brand-bright',
    label: 'Cerulean Blue (Logo Right Body & Left Ring)',
    hex: '#498FCC',
    rgb: 'rgb(73, 143, 204)',
    hsl: 'hsl(208, 56%, 54%)',
    origin: 'Inner oval right glow & outer ring left arc',
  },
  {
    token: '--brand-light',
    label: 'Ice Cyan Swoosh (Logo Right Crescent)',
    hex: '#9CD9E7',
    rgb: 'rgb(156, 217, 231)',
    hsl: 'hsl(191, 61%, 76%)',
    origin: 'Right curved light-blue swoosh accent',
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
  primary: '#375F9C',   // Sampled royal blue core (6.45:1 contrast with white text)
  secondary: '#282A75', // Sampled deep navy (12.16:1 contrast with white text)
  accent: '#282A75',    // Matched MinMax deep navy primary-emphasis CTA (12.16:1 contrast with white text)
  neutral: '#0A1020',   // Logo-matched deep midnight navy neutral
  success: '#15803D',   // Distinct WCAG AA emerald green
  warning: '#B45309',   // Distinct WCAG AA industrial amber
  danger: '#B91C1C',    // Distinct WCAG AA safety crimson
};

export const BRAND_BLUE_SCALE: Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900, string> = {
  50: '#F1F7FC',
  100: '#E1EEF8',
  200: '#C3DDF0',
  300: '#9CD9E7', // exact sampled swoosh blue
  400: '#498FCC', // exact sampled bright blue
  500: '#375F9C', // exact sampled primary royal blue
  600: '#2E4F86',
  700: '#282A75', // exact sampled deep navy
  800: '#1D2059',
  900: '#12153D',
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
  const primaryHover = mixHex(colors.primary, '#0A1020', 0.25);
  const accentHover = mixHex(colors.accent, '#0A1020', 0.25);
  const primaryTintLight = mixHex(colors.primary, '#FFFFFF', 0.9);
  const primaryTintDark = mixHex(colors.primary, '#0D1528', 0.72);

  root.style.setProperty('--brand-primary', colors.primary);
  root.style.setProperty('--brand-primary-hover', primaryHover);
  root.style.setProperty('--brand-secondary', colors.secondary);
  root.style.setProperty('--brand-accent', colors.accent);
  root.style.setProperty('--brand-accent-hover', accentHover);
  root.style.setProperty('--brand-success', colors.success);
  root.style.setProperty('--brand-warning', colors.warning);
  root.style.setProperty('--brand-danger', colors.danger);

  if (theme === 'dark') {
    root.style.setProperty('--brand-interactive', '#9CD9E7');
    root.style.setProperty('--brand-tint', primaryTintDark);
    root.style.setProperty('--surface-canvas', '#090F1E');
    root.style.setProperty('--surface-sidebar', '#090F1E');
    root.style.setProperty('--surface-card', '#10192E');
    root.style.setProperty('--surface-elevated', '#16233E');
    root.style.setProperty('--border-subtle', '#223357');
    root.style.setProperty('--text-primary', '#F8FAFC');
    root.style.setProperty('--text-secondary', '#CBD5E1');
  } else {
    root.style.setProperty('--brand-interactive', colors.primary);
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
