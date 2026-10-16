import { describe, expect, it } from 'vitest';
import { createPaymentSchema } from './schema';

const valid = { amount: '1500.50', reference: 'order-1', customerEmail: '', description: '' };

function amountError(amount: string): string | undefined {
  const result = createPaymentSchema.safeParse({ ...valid, amount });
  if (result.success) return undefined;
  return result.error.issues.find((issue) => issue.path[0] === 'amount')?.message;
}

describe('createPaymentSchema amount', () => {
  it.each(['1', '1.00', '12.5', '1500.50', '10000000', '10000000.00', '1.99'])('accepts %s', (amount) => {
    expect(amountError(amount)).toBeUndefined();
  });

  it('rejects more than 2 decimal places', () => {
    expect(amountError('12.345')).toBe('Use at most 2 decimal places');
    expect(amountError('1.001')).toBe('Use at most 2 decimal places');
  });

  it('rejects amounts below the ₦1 minimum', () => {
    expect(amountError('0')).toBe('The minimum amount is ₦1.00');
    expect(amountError('0.99')).toBe('The minimum amount is ₦1.00');
    expect(amountError('0.01')).toBe('The minimum amount is ₦1.00');
  });

  it('rejects amounts above the ₦10,000,000 maximum', () => {
    expect(amountError('10000000.01')).toBe('The maximum amount is ₦10,000,000.00');
    expect(amountError('99999999')).toBe('The maximum amount is ₦10,000,000.00');
  });

  it.each(['abc', '-5', '1e3', '1,000', '12.', '.5', '1 000'])('rejects non-numeric input %j', (amount) => {
    expect(amountError(amount)).toBe('Enter a valid amount, for example 1500 or 1500.50');
  });

  it('requires an amount', () => {
    expect(amountError('')).toBe('Enter an amount');
    expect(amountError('   ')).toBe('Enter an amount');
  });
});

describe('createPaymentSchema other fields', () => {
  it('accepts a complete valid form', () => {
    expect(createPaymentSchema.safeParse({ ...valid, customerEmail: 'ada@example.com', description: '2 x jollof' }).success).toBe(true);
  });

  it('requires a reference', () => {
    const result = createPaymentSchema.safeParse({ ...valid, reference: '   ' });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid email but allows an empty one', () => {
    expect(createPaymentSchema.safeParse({ ...valid, customerEmail: 'not-an-email' }).success).toBe(false);
    expect(createPaymentSchema.safeParse({ ...valid, customerEmail: '' }).success).toBe(true);
  });
});
