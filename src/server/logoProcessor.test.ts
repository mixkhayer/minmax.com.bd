import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { processClientLogoBuffer } from './logoProcessor';

function decodeDataUrl(dataUrl: string): Buffer {
  const idx = dataUrl.indexOf(',');
  assert.ok(idx > 0, 'Expected valid base64 data URL');
  return Buffer.from(dataUrl.slice(idx + 1), 'base64');
}

test('processClientLogoBuffer trims margins, generates 160/320/640 WebP & AVIF + grayscale variants', async () => {
  // 420x200 transparent SVG rasterized to PNG with thick outer padding around a crisp center block
  const svgWithPadding = `
    <svg xmlns="http://www.w3.org/2000/svg" width="420" height="200" viewBox="0 0 420 200">
      <rect width="420" height="200" fill="white" />
      <rect x="80" y="50" width="260" height="100" fill="#0F2E6E" />
      <rect x="110" y="75" width="200" height="50" fill="#FFFFFF" />
      <rect x="130" y="90" width="160" height="20" fill="#2E75B6" />
    </svg>
  `;
  const paddedPng = await sharp(Buffer.from(svgWithPadding)).png().toBuffer();

  const res = await processClientLogoBuffer(paddedPng, 'padded-logo.png', 'image/png');
  assert.equal(res.ok, true, `Expected crisp PNG to pass, got error: ${res.error}`);
  const variants = res.variants;
  if (!variants?.webp || !variants?.avif || !variants?.grayscaleUrl) {
    throw new Error('Expected webp, avif, and grayscaleUrl variants');
  }
  assert.equal(variants.trimmed, true, 'Outer whitespace padding should be trimmed');
  assert.ok((res.width ?? 999) < 420, `Trimmed width (${res.width}) should be smaller than 420`);
  assert.ok((res.height ?? 999) < 200, `Trimmed height (${res.height}) should be smaller than 200`);

  assert.ok(variants.webp.w160.startsWith('data:image/webp;base64,'));
  assert.ok(variants.webp.w320.startsWith('data:image/webp;base64,'));
  assert.ok(variants.webp.w640.startsWith('data:image/webp;base64,'));
  assert.ok(variants.avif.w160.startsWith('data:image/avif;base64,'));
  assert.ok(variants.avif.w320.startsWith('data:image/avif;base64,'));
  assert.ok(variants.avif.w640.startsWith('data:image/avif;base64,'));
  assert.ok(variants.grayscaleUrl.startsWith('data:image/webp;base64,'));

  const w160Meta = await sharp(decodeDataUrl(variants.webp.w160)).metadata();
  const w320Meta = await sharp(decodeDataUrl(variants.avif.w320)).metadata();
  const w640Meta = await sharp(decodeDataUrl(variants.webp.w640)).metadata();
  assert.equal(w160Meta.width, 160);
  assert.equal(w320Meta.width, 320);
  assert.equal(w640Meta.width, 640);

  // Confirm grayscale output has desaturated chroma across sampled pixels
  const grayRaw = await sharp(decodeDataUrl(variants.grayscaleUrl)).ensureAlpha().raw().toBuffer();
  let maxChroma = 0;
  for (let i = 0; i < grayRaw.length; i += 4) {
    const chroma = Math.max(
      Math.abs(grayRaw[i] - grayRaw[i + 1]),
      Math.abs(grayRaw[i + 1] - grayRaw[i + 2])
    );
    if (chroma > maxChroma) maxChroma = chroma;
  }
  assert.ok(maxChroma <= 3, `Grayscale variant should have near-zero chroma (max=${maxChroma})`);
});

test('processClientLogoBuffer rejects blurry, low-resolution, flat, and unsafe SVG inputs', async () => {
  const crispSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="320" height="120" viewBox="0 0 320 120">
      <rect width="320" height="120" fill="white" />
      <rect x="20" y="20" width="280" height="80" fill="#0F2E6E" />
      <rect x="60" y="45" width="200" height="30" fill="#FFFFFF" />
    </svg>
  `;
  const blurryPng = await sharp(Buffer.from(crispSvg)).blur(12).png().toBuffer();
  const blurryRes = await processClientLogoBuffer(blurryPng, 'blurry.png', 'image/png');
  assert.equal(blurryRes.ok, false, 'Heavily blurred PNG should be rejected automatically');
  assert.match(blurryRes.error ?? '', /blurry|sharpness/i);

  const tinyPng = await sharp({
    create: { width: 120, height: 60, channels: 4, background: { r: 20, g: 50, b: 140, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const tinyRes = await processClientLogoBuffer(tinyPng, 'tiny.png', 'image/png');
  assert.equal(tinyRes.ok, false, 'Low-resolution raster (<200px) should be rejected');
  assert.match(tinyRes.error ?? '', /low-resolution/i);

  const flatPng = await sharp({
    create: { width: 300, height: 100, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const flatRes = await processClientLogoBuffer(flatPng, 'flat.png', 'image/png');
  assert.equal(flatRes.ok, false, 'Blank/uniform raster should be rejected');

  const unsafeSvg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100"><script>alert(1)</script><rect width="240" height="100"/></svg>'
  );
  const unsafeRes = await processClientLogoBuffer(unsafeSvg, 'xss.svg', 'image/svg+xml');
  assert.equal(unsafeRes.ok, false, 'Unsafe SVG with <script> should be rejected');

  const safeSvg = Buffer.from(crispSvg);
  const safeSvgRes = await processClientLogoBuffer(safeSvg, 'clean.svg', 'image/svg+xml');
  assert.equal(safeSvgRes.ok, true, 'Clean SVG should succeed and generate WebP/AVIF variants');
  assert.ok(safeSvgRes.variants?.avif?.w160.startsWith('data:image/avif;base64,'));
});
