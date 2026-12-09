import { CurrencyCode, DimensionUnit, ExchangeRate, Language, WeightUnit } from './types';
import { CURRENCY_SYMBOLS, DEFAULT_EXCHANGE_RATES, convertFromBdt } from './currency';

/**
 * Format an ISO timestamp as DD-MM-YYYY in Asia/Dhaka timezone (or fallback UTC+6 math).
 */
export function formatDateDDMMYYYY(isoInput: string): string {
  const d = new Date(isoInput);
  if (Number.isNaN(d.getTime())) return isoInput;
  // Convert to Asia/Dhaka (UTC+6, no DST) deterministically
  const dhakaMs = d.getTime() + 6 * 3600 * 1000;
  const dhaka = new Date(dhakaMs);
  const dd = String(dhaka.getUTCDate()).padStart(2, '0');
  const mm = String(dhaka.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = dhaka.getUTCFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

/**
 * Format an ISO timestamp as DD-MM-YYYY HH:mm in Asia/Dhaka timezone (UTC+6).
 */
export function formatDateTimeDhaka(isoInput: string): string {
  const d = new Date(isoInput);
  if (Number.isNaN(d.getTime())) return isoInput;
  const dhakaMs = d.getTime() + 6 * 3600 * 1000;
  const dhaka = new Date(dhakaMs);
  const dd = String(dhaka.getUTCDate()).padStart(2, '0');
  const mm = String(dhaka.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = dhaka.getUTCFullYear();
  const hh = String(dhaka.getUTCHours()).padStart(2, '0');
  const min = String(dhaka.getUTCMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

/**
 * Format BDT with Bangla lakh/crore comma grouping (e.g. 12,34,567) when currency is BDT,
 * and standard international grouping for USD/EUR/GBP/AED.
 */
export function formatMoneyLocalized(
  amountBdt: number,
  displayCurrency: CurrencyCode,
  language: Language = 'en',
  rates: ExchangeRate[] = DEFAULT_EXCHANGE_RATES
): string {
  const converted = convertFromBdt(amountBdt, displayCurrency, rates);
  const symbol = CURRENCY_SYMBOLS[displayCurrency];
  if (displayCurrency === 'BDT') {
    const locale = language === 'bn' ? 'bn-BD' : 'en-IN';
    return `${symbol} ${Math.round(converted).toLocaleString(locale)}`;
  }
  return `${symbol} ${converted.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatLength(mm: number, unit: DimensionUnit): string {
  if (unit === 'in') {
    return `${(mm / 25.4).toFixed(1)} in`;
  }
  return `${Math.round(mm).toLocaleString('en-US')} mm`;
}

export function formatMass(kg: number, unit: WeightUnit): string {
  if (unit === 'lb') {
    return `${Math.round(kg * 2.20462).toLocaleString('en-US')} lb`;
  }
  return `${Math.round(kg).toLocaleString('en-US')} kg`;
}
