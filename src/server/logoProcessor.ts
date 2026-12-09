import crypto from 'crypto';
import sharp from 'sharp';
import {
  detectLogoFormatAndMime,
  estimateRasterSharpnessFromGrayscale,
  sanitizeAndValidateSvg,
} from '../core/logoPipeline';
import { ClientLogoVariants } from '../core/types';

export interface ProcessedLogoResult {
  ok: boolean;
  format?: 'png' | 'jpg' | 'webp' | 'svg';
  width?: number;
  height?: number;
  sha256?: string;
  warnings: string[];
  sanitizedDataUrl?: string;
  variants?: ClientLogoVariants;
  error?: string;
}

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const MIN_RASTER_WIDTH = 200;
const MIN_RASTER_HEIGHT = 48;
const MIN_TRIMMED_WIDTH = 100;
const MIN_TRIMMED_HEIGHT = 24;

async function encodeVariantSizes(
  sourceBuffer: Buffer,
  isSvg: boolean
): Promise<{
  webp: { w160: string; w320: string; w640: string };
  avif: { w160: string; w320: string; w640: string };
  grayscaleUrl: string;
}> {
  const sizes = [160, 320, 640] as const;

  const makePipeline = (width: number) =>
    sharp(sourceBuffer, isSvg ? { density: 192 } : undefined).resize({
      width,
      fit: 'inside',
      withoutEnlargement: false,
      kernel: sharp.kernel.lanczos3,
    });

  const [webp160, webp320, webp640, avif160, avif320, avif640, gray320] = await Promise.all([
    makePipeline(sizes[0]).webp({ quality: 84 }).toBuffer(),
    makePipeline(sizes[1]).webp({ quality: 84 }).toBuffer(),
    makePipeline(sizes[2]).webp({ quality: 84 }).toBuffer(),
    makePipeline(sizes[0]).avif({ quality: 62, effort: 2 }).toBuffer(),
    makePipeline(sizes[1]).avif({ quality: 62, effort: 2 }).toBuffer(),
    makePipeline(sizes[2]).avif({ quality: 62, effort: 2 }).toBuffer(),
    makePipeline(sizes[1]).grayscale().webp({ quality: 82 }).toBuffer(),
  ]);

  return {
    webp: {
      w160: `data:image/webp;base64,${webp160.toString('base64')}`,
      w320: `data:image/webp;base64,${webp320.toString('base64')}`,
      w640: `data:image/webp;base64,${webp640.toString('base64')}`,
    },
    avif: {
      w160: `data:image/avif;base64,${avif160.toString('base64')}`,
      w320: `data:image/avif;base64,${avif320.toString('base64')}`,
      w640: `data:image/avif;base64,${avif640.toString('base64')}`,
    },
    grayscaleUrl: `data:image/webp;base64,${gray320.toString('base64')}`,
  };
}

/**
 * Server-side image processing pipeline for client logos:
 * 1. Validates declared & magic MIME types.
 * 2. Sanitizes & rejects unsafe SVGs.
 * 3. Trims excess margins and rejects low-resolution (<200px) or blurry/flat raster images.
 * 4. Generates WebP & AVIF responsive variants (160px, 320px, 640px) + grayscale variant.
 */
export async function processClientLogoBuffer(
  buffer: Buffer,
  filename = 'client-logo',
  declaredMime?: string | null
): Promise<ProcessedLogoResult> {
  if (!buffer || buffer.length === 0) {
    return { ok: false, warnings: [], error: 'Uploaded file is empty.' };
  }
  if (buffer.length > MAX_LOGO_BYTES) {
    return { ok: false, warnings: [], error: 'Logo file exceeds maximum 5 MB limit.' };
  }

  const mimeCheck = detectLogoFormatAndMime(buffer, filename, declaredMime);
  if (!mimeCheck.ok || !mimeCheck.format || !mimeCheck.detectedMime) {
    return { ok: false, warnings: [], error: mimeCheck.error || 'Unsupported image format.' };
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const warnings: string[] = [];
  const nowIso = new Date().toISOString();

  // Branch A: Vector SVG (sanitize + rasterize WebP/AVIF + grayscale)
  if (mimeCheck.format === 'svg') {
    const svgCheck = sanitizeAndValidateSvg(buffer.toString('utf-8'));
    if (!svgCheck.ok || !svgCheck.sanitized) {
      return { ok: false, warnings, error: svgCheck.error };
    }
    if (/#ffffff|#fff|fill="white"/i.test(svgCheck.sanitized)) {
      warnings.push('Light/white strokes detected inside SVG; verify legibility on light backgrounds.');
    }

    const sanitizedBuf = Buffer.from(svgCheck.sanitized, 'utf-8');
    let width = 400;
    let height = 160;
    let trimmedSvgSource = sanitizedBuf;
    let trimmed = false;

    try {
      const renderedPng = await sharp(sanitizedBuf, { density: 192 }).png().toBuffer();
      const trimmedPng = await sharp(renderedPng)
        .ensureAlpha()
        .trim({ threshold: 8 })
        .png()
        .toBuffer({ resolveWithObject: true });
      trimmedSvgSource = trimmedPng.data;
      width = trimmedPng.info.width || width;
      height = trimmedPng.info.height || height;
      trimmed = true;
    } catch {
      // Fallback: render untrimmed SVG
      const meta = await sharp(sanitizedBuf, { density: 144 }).metadata();
      width = meta.width || width;
      height = meta.height || height;
    }

    const encoded = await encodeVariantSizes(trimmedSvgSource, false);
    return {
      ok: true,
      format: 'svg',
      width,
      height,
      sha256,
      warnings,
      sanitizedDataUrl: `data:image/svg+xml;base64,${sanitizedBuf.toString('base64')}`,
      variants: {
        webp: encoded.webp,
        avif: encoded.avif,
        grayscaleUrl: encoded.grayscaleUrl,
        trimmed,
        sharpnessScore: 100,
        originalMime: mimeCheck.detectedMime,
        processedAt: nowIso,
      },
    };
  }

  // Branch B: Raster PNG / JPG / WebP
  try {
    const rawMeta = await sharp(buffer).metadata();
    const origWidth = rawMeta.width ?? 0;
    const origHeight = rawMeta.height ?? 0;

    if (origWidth < MIN_RASTER_WIDTH || origHeight < MIN_RASTER_HEIGHT) {
      return {
        ok: false,
        warnings,
        error: `Low-resolution raster rejected (${origWidth}×${origHeight}px). Minimum ${MIN_RASTER_WIDTH}×${MIN_RASTER_HEIGHT}px required.`,
      };
    }

    if (mimeCheck.format === 'jpg') {
      warnings.push('JPG logos have opaque backgrounds; consider PNG/SVG with transparency for dark surfaces.');
    }

    // Trim redundant outer whitespace / transparent margins
    let trimmedBuffer: Buffer;
    let finalWidth = origWidth;
    let finalHeight = origHeight;
    let trimmed = false;

    try {
      const trimOut = await sharp(buffer)
        .ensureAlpha()
        .trim({ threshold: 12 })
        .png()
        .toBuffer({ resolveWithObject: true });
      trimmedBuffer = trimOut.data;
      finalWidth = trimOut.info.width;
      finalHeight = trimOut.info.height;
      trimmed = finalWidth < origWidth || finalHeight < origHeight;
    } catch {
      // Uniform image causes trim() to throw
      return {
        ok: false,
        warnings,
        error: 'Blank or uniform-color raster image rejected automatically.',
      };
    }

    if (finalWidth < MIN_TRIMMED_WIDTH || finalHeight < MIN_TRIMMED_HEIGHT) {
      return {
        ok: false,
        warnings,
        error: `Trimmed logo mark (${finalWidth}×${finalHeight}px) is too small/low-resolution after margin removal.`,
      };
    }

    // Decode normalized grayscale pixels to detect flat or blurry raster uploads
    const grayInspection = await sharp(trimmedBuffer)
      .resize({ width: 320, withoutEnlargement: true })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const sharpness = estimateRasterSharpnessFromGrayscale(
      grayInspection.data,
      grayInspection.info.width,
      grayInspection.info.height
    );

    if (sharpness.isFlat) {
      return {
        ok: false,
        warnings,
        error: 'Flat or blank raster image rejected automatically.',
      };
    }
    if (sharpness.isBlurry) {
      return {
        ok: false,
        warnings,
        error: `Blurry or low-detail raster image rejected automatically (sharpness score ${sharpness.sharpnessScore} < 32).`,
      };
    }

    const [encoded, cleanWebpPrimary] = await Promise.all([
      encodeVariantSizes(trimmedBuffer, false),
      sharp(trimmedBuffer).webp({ quality: 88 }).toBuffer(),
    ]);

    return {
      ok: true,
      format: 'webp',
      width: finalWidth,
      height: finalHeight,
      sha256,
      warnings,
      sanitizedDataUrl: `data:image/webp;base64,${cleanWebpPrimary.toString('base64')}`,
      variants: {
        webp: encoded.webp,
        avif: encoded.avif,
        grayscaleUrl: encoded.grayscaleUrl,
        trimmed,
        sharpnessScore: sharpness.sharpnessScore,
        originalMime: mimeCheck.detectedMime,
        processedAt: nowIso,
      },
    };
  } catch (err) {
    return {
      ok: false,
      warnings,
      error: `Failed to decode or process raster image: ${(err as Error).message}`,
    };
  }
}

export function extractDataUrlMimeAndBuffer(input: string): { declaredMime: string | null; buffer: Buffer } {
  const match = input.match(/^data:([^;]+);base64,(.*)$/i);
  if (match) {
    return {
      declaredMime: match[1].trim().toLowerCase(),
      buffer: Buffer.from(match[2], 'base64'),
    };
  }
  const cleanB64 = input.includes(',') ? input.split(',')[1] : input;
  return {
    declaredMime: null,
    buffer: Buffer.from(cleanB64, 'base64'),
  };
}
