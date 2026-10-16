import { describe, expect, it } from 'vitest';
import { formatNaira, MAX_KOBO, MIN_KOBO, nairaToKobo } from './money';

describe('nairaToKobo', () => {
  it.each([
    ['12.5', 1250],
    ['12.50', 1250],
    ['12', 1200],
    ['0.01', 1],
    ['0.1', 10],
    ['1', 100],
    ['5000', 500_000],
    ['5000.00', 500_000],
    ['10000000', 1_000_000_000],
    [' 7.25 ', 725],
  ])('converts %s to %i kobo exactly', (input, expected) => {
    expect(nairaToKobo(input)).toBe(expected);
  });

  it('is exact for the amounts where floating point would drift', () => {
    // 0.07 * 100 === 7.000000000000001 and 1.15 * 100 === 114.99999999999999 in IEEE-754 doubles.
    expect(nairaToKobo('0.07')).toBe(7);
    expect(nairaToKobo('1.15')).toBe(115);
    expect(nairaToKobo('4.35')).toBe(435);
    expect(nairaToKobo('19.99')).toBe(1999);
    expect(nairaToKobo('1234567.89')).toBe(123_456_789);
  });

  it.each(['', '   ', 'abc', '12.345', '12.', '.5', '-5', '+5', '1e3', '1,000', '₦5', '5 000', '12.5.1'])(
    'rejects %j',
    (input) => {
      expect(nairaToKobo(input)).toBeNull();
    },
  );

  it('always returns a safe integer', () => {
    const kobo = nairaToKobo('999999999999.99');
    expect(Number.isSafeInteger(kobo)).toBe(true);
  });
});

describe('formatNaira', () => {
  it.each([
    [500_000, '₦5,000.00'],
    [1250, '₦12.50'],
    [1, '₦0.01'],
    [0, '₦0.00'],
    [100, '₦1.00'],
    [123_456_789, '₦1,234,567.89'],
    [MAX_KOBO, '₦10,000,000.00'],
  ])('formats %i kobo as %s', (kobo, expected) => {
    expect(formatNaira(kobo)).toBe(expected);
  });

  it('refuses non-integer or negative kobo', () => {
    expect(() => formatNaira(12.5)).toThrow(RangeError);
    expect(() => formatNaira(-1)).toThrow(RangeError);
    expect(() => formatNaira(Number.NaN)).toThrow(RangeError);
  });

  it('round-trips with nairaToKobo', () => {
    for (const kobo of [MIN_KOBO, 101, 999, 1250, 166_700, 20_000_000, MAX_KOBO]) {
      const naira = formatNaira(kobo).replace('₦', '').replaceAll(',', '');
      expect(nairaToKobo(naira)).toBe(kobo);
    }
  });
});
