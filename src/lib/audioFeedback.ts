// Lightweight Web Audio API feedback utility for shop-floor QR/barcode scan confirmation.
// Degrades cleanly when AudioContext is unavailable (e.g., SSR, node tests, or restricted playback).

let sharedAudioCtx: AudioContext | null = null;
let soundPlayCount = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export function getBarcodeSoundTriggerCount(): number {
  return soundPlayCount;
}

export function playBarcodeSuccessSound(enabled = true): boolean {
  if (!enabled) return false;
  soundPlayCount += 1;
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    // Dual-tone crisp warehouse scanner confirmation chime (A5 -> E6)
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(880, now);
    osc1.frequency.setValueAtTime(1318.5, now + 0.085);
    osc1.connect(gain);

    osc1.start(now);
    osc1.stop(now + 0.23);
    return true;
  } catch {
    return false;
  }
}
