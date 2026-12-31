import crypto from 'node:crypto';
import net from 'node:net';

/**
 * Constant-time equality check for secret tokens / signatures.
 */
export function safeTokenEquals(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Meta WhatsApp Cloud API webhook X-Hub-Signature-256 HMAC-SHA256 signature.
 * Fails closed when no signing secret is configured.
 */
export function verifyMetaWhatsappSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secrets: Array<string | undefined>,
): { valid: boolean; reason: string } {
  const activeSecrets = secrets.map((s) => String(s || '').trim()).filter(Boolean);
  if (activeSecrets.length === 0) {
    return { valid: false, reason: 'WHATSAPP_APP_SECRET is not configured on the server.' };
  }
  const header = String(signatureHeader || '').trim();
  if (!header.startsWith('sha256=')) {
    return { valid: false, reason: 'Missing or malformed X-Hub-Signature-256 header.' };
  }
  const providedHex = header.slice('sha256='.length).trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(providedHex)) {
    return { valid: false, reason: 'Invalid HMAC digest format.' };
  }

  const providedBuf = Buffer.from(providedHex, 'hex');
  for (const secret of activeSecrets) {
    const expectedBuf = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest();
    if (expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return { valid: true, reason: 'Verified' };
    }
  }
  return { valid: false, reason: 'Signature mismatch.' };
}

function isBlockedIp(host: string): boolean {
  const lower = host.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) {
    return true;
  }
  const family = net.isIP(lower);
  if (family === 4) {
    const parts = lower.split('.').map((n) => Number(n));
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (family === 6) {
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that an outbound email relay URL is strictly HTTPS and not targeting loopback/private hosts (SSRF guard).
 */
export function validateSafeHttpsRelayUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
    if (!hostname || isBlockedIp(hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}
