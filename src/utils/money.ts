import type { CurrencyCode } from '@/types/models';

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export function getCurrencySymbol(currency: CurrencyCode = 'INR'): string {
  return CURRENCY_SYMBOLS[currency] ?? '₹';
}

/**
 * Formats integer part using Indian numbering system (1,00,000) for INR
 * or Western grouping (100,000) for other currencies.
 * Avoids relying on Intl locale consistency across Android Hermes builds.
 */
function groupIntegerPart(digits: string, useIndianGrouping: boolean): string {
  if (!useIndianGrouping) {
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

export interface FormatMoneyOptions {
  currency?: CurrencyCode;
  showSign?: boolean;
  compact?: boolean;
  hideDecimalsIfWhole?: boolean;
  masked?: boolean;
}

export function formatMoney(
  minorUnits: number,
  options: FormatMoneyOptions = {},
): string {
  const {
    currency = 'INR',
    showSign = false,
    compact = false,
    hideDecimalsIfWhole = false,
    masked = false,
  } = options;

  const symbol = getCurrencySymbol(currency);
  if (masked) {
    return `${symbol}•••••`;
  }

  const safeMinor = Math.round(Number.isFinite(minorUnits) ? minorUnits : 0);
  const isNegative = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);

  const sign = isNegative ? '−' : showSign && safeMinor > 0 ? '+' : '';

  if (compact) {
    const major = absMinor / 100;
    if (currency === 'INR') {
      if (major >= 10_000_000) return `${sign}${symbol}${(major / 10_000_000).toFixed(2).replace(/\.?0+$/, '')}Cr`;
      if (major >= 100_000) return `${sign}${symbol}${(major / 100_000).toFixed(2).replace(/\.?0+$/, '')}L`;
      if (major >= 1_000) return `${sign}${symbol}${(major / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    } else {
      if (major >= 1_000_000) return `${sign}${symbol}${(major / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
      if (major >= 1_000) return `${sign}${symbol}${(major / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    }
  }

  const majorPart = Math.floor(absMinor / 100);
  const minorPart = absMinor % 100;
  const grouped = groupIntegerPart(String(majorPart), currency === 'INR');

  if (hideDecimalsIfWhole && minorPart === 0) {
    return `${sign}${symbol}${grouped}`;
  }
  return `${sign}${symbol}${grouped}.${String(minorPart).padStart(2, '0')}`;
}

/**
 * Safely parses a user-entered decimal currency string (e.g. "1,250.50" or "450")
 * into exact integer minor units (paise/cents) without float drift.
 */
export function parseAmountToMinor(input: string): number | null {
  const cleaned = input.replace(/[,₹$€£\s]/g, '');
  if (!cleaned) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [wholeStr = '0', fracStr = ''] = unsigned.split('.');
  const whole = Number.parseInt(wholeStr, 10);
  const frac = Number.parseInt(fracStr.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) return null;

  const total = whole * 100 + frac;
  if (!Number.isSafeInteger(total)) return null;
  return isNegative ? -total : total;
}

export function minorToInputString(minorUnits: number): string {
  const absMinor = Math.abs(Math.round(minorUnits));
  const major = Math.floor(absMinor / 100);
  const minor = absMinor % 100;
  const prefix = minorUnits < 0 ? '-' : '';
  return minor === 0 ? `${prefix}${major}` : `${prefix}${major}.${String(minor).padStart(2, '0')}`;
}
