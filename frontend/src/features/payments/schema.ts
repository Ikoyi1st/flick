import { z } from 'zod';
import { formatNaira, MAX_KOBO, MIN_KOBO, nairaToKobo } from '../../lib/money';

/**
 * The create-payment form works in naira strings (that is what people type). The schema validates the string
 * against the same rules the API enforces; the conversion to kobo happens afterwards, exactly, in nairaToKobo.
 */
export const createPaymentSchema = z.object({
  amount: z
    .string()
    .trim()
    .min(1, 'Enter an amount')
    .superRefine((value, ctx) => {
      if (!/^\d+(\.\d*)?$/.test(value) || value.endsWith('.')) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid amount, for example 1500 or 1500.50' });
        return;
      }

      const decimals = value.split('.')[1]?.length ?? 0;
      if (decimals > 2) {
        ctx.addIssue({ code: 'custom', message: 'Use at most 2 decimal places' });
        return;
      }

      const kobo = nairaToKobo(value);
      if (kobo === null) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid amount, for example 1500 or 1500.50' });
      } else if (kobo < MIN_KOBO) {
        ctx.addIssue({ code: 'custom', message: `The minimum amount is ${formatNaira(MIN_KOBO)}` });
      } else if (kobo > MAX_KOBO) {
        ctx.addIssue({ code: 'custom', message: `The maximum amount is ${formatNaira(MAX_KOBO)}` });
      }
    }),
  reference: z.string().trim().min(1, 'Enter a reference').max(100, 'Use at most 100 characters'),
  customerEmail: z
    .string()
    .trim()
    .max(254, 'Use at most 254 characters')
    .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address'),
  description: z.string().trim().max(500, 'Use at most 500 characters'),
});

export type CreatePaymentFormValues = z.infer<typeof createPaymentSchema>;
