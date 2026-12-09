import { CurrencyCode, ExchangeRate } from './types';

export const DEFAULT_EXCHANGE_RATES: ExchangeRate[] = [
  { currency: 'BDT', rateToBdt: 1, effectiveDate: '2026-12-06' },
  { currency: 'USD', rateToBdt: 119.5, effectiveDate: '2026-12-06' },
  { currency: 'EUR', rateToBdt: 129.2, effectiveDate: '2026-12-06' },
  { currency: 'GBP', rateToBdt: 151.8, effectiveDate: '2026-12-06' },
  { currency: 'AED', rateToBdt: 32.54, effectiveDate: '2026-12-06' },
];

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  BDT: '৳',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'د.إ',
};

export function convertToBdt(
  amount: number,
  currency: CurrencyCode,
  rates: ExchangeRate[] = DEFAULT_EXCHANGE_RATES
): number {
  if (!Number.isFinite(amount)) return 0;
  if (currency === 'BDT') return Math.round(amount * 100) / 100;
  const rate = rates.find((r) => r.currency === currency)?.rateToBdt ?? 1;
  return Math.round(amount * rate * 100) / 100;
}

export function convertFromBdt(
  amountBdt: number,
  targetCurrency: CurrencyCode,
  rates: ExchangeRate[] = DEFAULT_EXCHANGE_RATES
): number {
  if (!Number.isFinite(amountBdt)) return 0;
  if (targetCurrency === 'BDT') return Math.round(amountBdt * 100) / 100;
  const rate = rates.find((r) => r.currency === targetCurrency)?.rateToBdt ?? 1;
  return Math.round((amountBdt / rate) * 100) / 100;
}

export function formatMoney(
  amountBdt: number,
  displayCurrency: CurrencyCode,
  rates: ExchangeRate[] = DEFAULT_EXCHANGE_RATES
): string {
  const converted = convertFromBdt(amountBdt, displayCurrency, rates);
  const symbol = CURRENCY_SYMBOLS[displayCurrency];
  return `${symbol} ${converted.toLocaleString('en-US', {
    minimumFractionDigits: displayCurrency === 'BDT' ? 0 : 2,
    maximumFractionDigits: displayCurrency === 'BDT' ? 0 : 2,
  })}`;
}
