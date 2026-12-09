import crypto from 'crypto';
import { ClientShowcaseRecord, SiteSettings } from './types';

export interface LogoValidationResult {
  ok: boolean;
  format?: 'png' | 'jpg' | 'webp' | 'svg';
  width?: number;
  height?: number;
  sha256?: string;
  warnings: string[];
  sanitizedDataUrl?: string;
  error?: string;
}

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const MIN_RASTER_WIDTH = 200;

export function sanitizeAndValidateSvg(rawSvg: string): { ok: boolean; sanitized?: string; error?: string } {
  const trimmed = rawSvg.trim();
  if (!trimmed.toLowerCase().includes('<svg')) {
    return { ok: false, error: 'Invalid SVG file: missing root <svg> element.' };
  }
  if (/<script\b/i.test(trimmed) || /<foreignObject\b/i.test(trimmed)) {
    return { ok: false, error: 'Unsafe SVG rejected: <script> and <foreignObject> elements are forbidden.' };
  }
  if (/\son[a-z]+\s*=/i.test(trimmed)) {
    return { ok: false, error: 'Unsafe SVG rejected: inline event handlers (on*) are forbidden.' };
  }
  if (/javascript:|data:text\/html/i.test(trimmed)) {
    return { ok: false, error: 'Unsafe SVG rejected: active script URI detected.' };
  }
  if (/(?:href|src)\s*=\s*["']\s*https?:\/\//i.test(trimmed)) {
    return { ok: false, error: 'Unsafe SVG rejected: external HTTP image/script references are forbidden.' };
  }

  // Strip comments and ensure clean SVG markup
  const cleaned = trimmed.replace(/<!--[\s\S]*?-->/g, '').trim();
  return { ok: true, sanitized: cleaned };
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  // IHDR chunk starts at byte 16
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0..SOF3
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    if (offset + 3 >= buf.length) break;
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    offset += 2 + segLen;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 30) return null;
  const chunkHeader = buf.toString('ascii', 12, 16);
  if (chunkHeader === 'VP8X' && buf.length >= 30) {
    const width = 1 + buf.readUIntLE(24, 3);
    const height = 1 + buf.readUIntLE(27, 3);
    return { width, height };
  }
  if (chunkHeader === 'VP8 ' && buf.length >= 30) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunkHeader === 'VP8L' && buf.length >= 25) {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return { width, height };
  }
  return null;
}

export function inspectLogoUpload(buffer: Buffer, filename = 'logo'): LogoValidationResult {
  if (!buffer || buffer.length === 0) {
    return { ok: false, warnings: [], error: 'Uploaded file is empty.' };
  }
  if (buffer.length > MAX_LOGO_BYTES) {
    return { ok: false, warnings: [], error: 'Logo file exceeds maximum 5 MB limit.' };
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const warnings: string[] = [];

  // Check PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const dims = parsePngDimensions(buffer);
    if (!dims || dims.width < MIN_RASTER_WIDTH) {
      return {
        ok: false,
        warnings,
        error: `PNG logo width (${dims?.width ?? 0}px) is below minimum ${MIN_RASTER_WIDTH}px requirement.`,
      };
    }
    return {
      ok: true,
      format: 'png',
      width: dims.width,
      height: dims.height,
      sha256,
      warnings,
      sanitizedDataUrl: `data:image/png;base64,${buffer.toString('base64')}`,
    };
  }

  // Check JPEG magic bytes: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    const dims = parseJpegDimensions(buffer);
    if (dims && dims.width < MIN_RASTER_WIDTH) {
      return {
        ok: false,
        warnings,
        error: `JPG logo width (${dims.width}px) is below minimum ${MIN_RASTER_WIDTH}px requirement.`,
      };
    }
    warnings.push('JPG logos have opaque backgrounds; consider PNG/SVG with transparency for dark surfaces.');
    return {
      ok: true,
      format: 'jpg',
      width: dims?.width ?? 400,
      height: dims?.height ?? 200,
      sha256,
      warnings,
      sanitizedDataUrl: `data:image/jpeg;base64,${buffer.toString('base64')}`,
    };
  }

  // Check WebP magic bytes: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const dims = parseWebpDimensions(buffer);
    if (dims && dims.width < MIN_RASTER_WIDTH) {
      return {
        ok: false,
        warnings,
        error: `WebP logo width (${dims.width}px) is below minimum ${MIN_RASTER_WIDTH}px requirement.`,
      };
    }
    return {
      ok: true,
      format: 'webp',
      width: dims?.width ?? 400,
      height: dims?.height ?? 200,
      sha256,
      warnings,
      sanitizedDataUrl: `data:image/webp;base64,${buffer.toString('base64')}`,
    };
  }

  // Check SVG text payload
  const asUtf8 = buffer.toString('utf-8');
  if (filename.toLowerCase().endsWith('.svg') || asUtf8.trimStart().startsWith('<')) {
    const svgCheck = sanitizeAndValidateSvg(asUtf8);
    if (!svgCheck.ok || !svgCheck.sanitized) {
      return { ok: false, warnings, error: svgCheck.error };
    }
    if (/#ffffff|#fff|fill="white"/i.test(svgCheck.sanitized)) {
      warnings.push('Light/white strokes detected inside SVG; verify legibility on light backgrounds.');
    }
    return {
      ok: true,
      format: 'svg',
      width: 400,
      height: 160,
      sha256,
      warnings,
      sanitizedDataUrl: `data:image/svg+xml;base64,${Buffer.from(svgCheck.sanitized, 'utf-8').toString('base64')}`,
    };
  }

  return {
    ok: false,
    warnings: [],
    error: 'Unsupported or corrupted image format. Only valid PNG, JPG, WebP, or sanitized SVG files are accepted.',
  };
}

export function isPermissionExpired(client: ClientShowcaseRecord, nowIso: string = new Date().toISOString()): boolean {
  if (!client.permission.expiryDate) return false;
  return new Date(nowIso).getTime() > new Date(client.permission.expiryDate).getTime();
}

export function isPermissionExpiringWithinDays(
  client: ClientShowcaseRecord,
  days = 30,
  nowIso: string = new Date().toISOString()
): boolean {
  if (!client.permission.expiryDate) return false;
  const nowMs = new Date(nowIso).getTime();
  const expMs = new Date(client.permission.expiryDate).getTime();
  const diffDays = (expMs - nowMs) / (1000 * 3600 * 24);
  return diffDays > 0 && diffDays <= days;
}

export function evaluateClientReadiness(
  client: ClientShowcaseRecord,
  nowIso: string = new Date().toISOString()
): { eligibleToPublish: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (client.confidentialNda) reasons.push('Confidential / NDA flag blocks public display.');
  if (!client.showOnWebsite) reasons.push('Website Showcase toggle is OFF.');
  if (!client.displayName.trim()) reasons.push('Public display name is missing.');
  if (!client.logoDataUrl) reasons.push('Validated company logo has not been uploaded.');
  if (!client.permission.granted) reasons.push('Client permission checkbox is unchecked.');
  if (!client.permission.method) reasons.push('Permission method is required.');
  if (!client.permission.grantedBy.trim() || !client.permission.grantedDate.trim()) {
    reasons.push('Granted-by contact and date are required.');
  }
  if (isPermissionExpired(client, nowIso)) {
    reasons.push('Logo permission has expired and must be renewed.');
  }
  return {
    eligibleToPublish: reasons.length === 0,
    reasons,
  };
}

export function normalizeLogoMime(mime?: string | null): string | null {
  if (!mime) return null;
  const clean = mime.split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  return clean || null;
}

export function detectLogoFormatAndMime(
  buffer: Buffer,
  filename = 'logo',
  declaredMime?: string | null
): {
  ok: boolean;
  format?: 'png' | 'jpg' | 'webp' | 'svg';
  detectedMime?: string;
  error?: string;
} {
  const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);
  const normalizedDeclared = normalizeLogoMime(declaredMime);
  if (normalizedDeclared && !ALLOWED_MIMES.has(normalizedDeclared)) {
    return {
      ok: false,
      error: `Unsupported MIME type "${normalizedDeclared}". Allowed types: PNG, JPEG, WebP, or SVG.`,
    };
  }

  let format: 'png' | 'jpg' | 'webp' | 'svg' | undefined;
  let detectedMime: string | undefined;

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    format = 'png';
    detectedMime = 'image/png';
  } else if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    format = 'jpg';
    detectedMime = 'image/jpeg';
  } else if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    format = 'webp';
    detectedMime = 'image/webp';
  } else {
    const asUtf8 = buffer.toString('utf-8');
    if (
      filename.toLowerCase().endsWith('.svg') ||
      normalizedDeclared === 'image/svg+xml' ||
      asUtf8.trimStart().startsWith('<')
    ) {
      if (asUtf8.toLowerCase().includes('<svg')) {
        format = 'svg';
        detectedMime = 'image/svg+xml';
      }
    }
  }

  if (!format || !detectedMime) {
    return {
      ok: false,
      error: 'Unsupported or corrupted image format. Only valid PNG, JPG, WebP, or SVG files are accepted.',
    };
  }

  if (normalizedDeclared && normalizedDeclared !== detectedMime) {
    return {
      ok: false,
      error: `MIME type mismatch: declared "${normalizedDeclared}" does not match actual "${detectedMime}" file header.`,
    };
  }

  return { ok: true, format, detectedMime };
}

export interface RasterSharpnessMetrics {
  sharpnessScore: number;
  stdDev: number;
  topEdgeMean: number;
  isFlat: boolean;
  isBlurry: boolean;
}

/**
 * Evaluates raster sharpness on single-channel grayscale pixel buffer using
 * 4-neighbor Laplacian edge energy (top 5% edge responses + intensity std-dev)
 * so logos with whitespace backgrounds are measured accurately on their strokes.
 */
export function estimateRasterSharpnessFromGrayscale(
  pixels: Uint8Array,
  width: number,
  height: number
): RasterSharpnessMetrics {
  if (width < 4 || height < 4 || pixels.length < width * height) {
    return { sharpnessScore: 0, stdDev: 0, topEdgeMean: 0, isFlat: true, isBlurry: true };
  }

  const total = width * height;
  let sum = 0;
  for (let i = 0; i < total; i++) {
    sum += pixels[i];
  }
  const mean = sum / total;

  let varSum = 0;
  for (let i = 0; i < total; i++) {
    const d = pixels[i] - mean;
    varSum += d * d;
  }
  const stdDev = Math.sqrt(varSum / total);
  if (stdDev < 3.5) {
    return {
      sharpnessScore: Number(stdDev.toFixed(2)),
      stdDev: Number(stdDev.toFixed(2)),
      topEdgeMean: 0,
      isFlat: true,
      isBlurry: true,
    };
  }

  const responses: number[] = [];
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const lap = Math.abs(
        4 * pixels[idx] -
          pixels[idx - 1] -
          pixels[idx + 1] -
          pixels[idx - width] -
          pixels[idx + width]
      );
      responses.push(lap);
    }
  }

  responses.sort((a, b) => b - a);
  const topCount = Math.max(8, Math.floor(responses.length * 0.05));
  let topSum = 0;
  for (let i = 0; i < topCount; i++) {
    topSum += responses[i];
  }
  const topEdgeMean = topSum / topCount;
  const sharpnessScore = Number(topEdgeMean.toFixed(2));
  const isBlurry = topEdgeMean < 32;

  return {
    sharpnessScore,
    stdDev: Number(stdDev.toFixed(2)),
    topEdgeMean: Number(topEdgeMean.toFixed(2)),
    isFlat: false,
    isBlurry,
  };
}

export function canClientBeVisibleOnPublicSite(
  client: ClientShowcaseRecord,
  settings: SiteSettings,
  environment: string,
  nowIso: string = new Date().toISOString()
): boolean {
  if (client.isSampleDemo && (!settings.showSampleClientsInTrial || environment !== 'trial')) {
    return false;
  }
  if (client.status !== 'published') return false;
  return evaluateClientReadiness(client, nowIso).eligibleToPublish;
}
