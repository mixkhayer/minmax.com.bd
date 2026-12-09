export interface ScrollControlState {
  showControl: boolean;
  direction: 'up' | 'down';
  progressPercent: number;
}

export function computeScrollControlState(
  scrollY: number,
  innerHeight: number,
  scrollHeight: number
): ScrollControlState {
  const maxScroll = Math.max(0, scrollHeight - innerHeight);
  if (maxScroll <= 48) {
    return {
      showControl: false,
      direction: 'down',
      progressPercent: 0,
    };
  }
  const safeY = Math.max(0, Math.min(maxScroll, scrollY));
  const progressPercent = Math.round((safeY / maxScroll) * 100);
  // When user is scrolled down past top threshold (or near bottom), offer "up" to return to top;
  // when near the top, offer "down" to scroll down.
  const threshold = Math.min(180, Math.max(60, Math.round(maxScroll * 0.25)));
  const direction: 'up' | 'down' = safeY >= threshold ? 'up' : 'down';
  return {
    showControl: true,
    direction,
    progressPercent,
  };
}

export interface WhatsAppTargetInfo {
  displayNumber: string;
  waDigits: string;
  waUrl: string;
  telUrl: string;
}

export const PUBLIC_WHATSAPP_DISPLAY = '+01713001300';
export const PUBLIC_WHATSAPP_WA_DIGITS = '8801713001300';

export function formatWhatsAppTarget(rawNumber?: string): WhatsAppTargetInfo {
  const digits = String(rawNumber || '').replace(/\D/g, '');
  // Normalize 01713001300 or 8801713001300 -> 8801713001300 while honoring explicit "+01713001300"
  let waDigits = PUBLIC_WHATSAPP_WA_DIGITS;
  if (digits.length >= 10) {
    if (digits.startsWith('01') && digits.length === 11) {
      waDigits = `88${digits}`;
    } else if (digits.startsWith('8801') && digits.length === 13) {
      waDigits = digits;
    } else {
      waDigits = digits;
    }
  }
  const localBanglaDisplay =
    waDigits === PUBLIC_WHATSAPP_WA_DIGITS
      ? PUBLIC_WHATSAPP_DISPLAY
      : rawNumber && rawNumber.startsWith('+')
      ? rawNumber
      : `+${waDigits}`;
  return {
    displayNumber: localBanglaDisplay,
    waDigits,
    waUrl: `https://wa.me/${waDigits}`,
    telUrl: `tel:+${waDigits}`,
  };
}
