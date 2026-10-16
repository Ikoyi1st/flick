/**
 * Money helpers. All amounts are integer kobo (₦1 = 100 kobo).
 * Nothing here uses floating point for money: user input is parsed from its digits and
 * kobo is formatted with integer division/remainder only.
 */

export const MIN_KOBO = 100; // ₦1
export const MAX_KOBO = 1_000_000_000; // ₦10,000,000

// 1–12 whole digits, optionally followed by a dot and 1–2 decimal digits. No signs, commas, exponents or spaces.
const NAIRA_PATTERN = /^(\d{1,12})(?:\.(\d{1,2}))?$/;

/**
 * Converts a naira string such as "12.5" to integer kobo (1250), exactly.
 * Returns null when the input is not a plain naira amount with at most 2 decimal places.
 */
export function nairaToKobo(input: string): number | null {
  const match = NAIRA_PATTERN.exec(input.trim());
  if (!match) return null;

  const whole = match[1] ?? '';
  const fraction = (match[2] ?? '').padEnd(2, '0');
  // whole <= 12 digits => whole * 100 stays well below Number.MAX_SAFE_INTEGER.
  return Number(whole) * 100 + Number(fraction);
}

const wholeNairaFormatter = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 0 });

/** Formats integer kobo as naira, e.g. 500000 -> "₦5,000.00". */
export function formatNaira(kobo: number): string {
  if (!Number.isSafeInteger(kobo) || kobo < 0) {
    throw new RangeError(`Expected a non-negative integer number of kobo, got ${kobo}`);
  }

  const remainder = kobo % 100;
  const whole = (kobo - remainder) / 100; // exact: kobo - remainder is a multiple of 100
  return `₦${wholeNairaFormatter.format(whole)}.${String(remainder).padStart(2, '0')}`;
}
