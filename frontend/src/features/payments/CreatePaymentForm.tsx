import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { nairaToKobo } from '../../lib/money';
import { createPaymentSchema, type CreatePaymentFormValues } from './schema';

export interface NewPaymentInput {
  /** Exact integer kobo, converted from the naira the user typed. */
  amountKobo: number;
  reference: string;
  customerEmail?: string;
  description?: string;
  idempotencyKey: string;
}

interface Props {
  onCreate: (input: NewPaymentInput) => Promise<void>;
}

const emptyValues: CreatePaymentFormValues = { amount: '', reference: '', customerEmail: '', description: '' };

export function CreatePaymentForm({ onCreate }: Props) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreatePaymentFormValues>({
    resolver: zodResolver(createPaymentSchema),
    defaultValues: emptyValues,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // A synchronous guard: state updates are async, so two clicks in the same tick would both see isSubmitting=false.
  const inFlight = useRef(false);
  // Retrying the *same* payload (e.g. after a timeout) reuses the idempotency key, so the server can never create
  // two payments for one intent. A changed payload gets a fresh key.
  const lastAttempt = useRef<{ signature: string; key: string } | null>(null);

  const submit = handleSubmit(async (values) => {
    if (inFlight.current) return;

    const amountKobo = nairaToKobo(values.amount);
    if (amountKobo === null) return; // unreachable: the schema already validated it

    const input = {
      amountKobo,
      reference: values.reference,
      customerEmail: values.customerEmail || undefined,
      description: values.description || undefined,
    };

    const signature = JSON.stringify(input);
    const key = lastAttempt.current?.signature === signature ? lastAttempt.current.key : crypto.randomUUID();
    lastAttempt.current = { signature, key };

    inFlight.current = true;
    setIsSubmitting(true);
    setServerError(null);
    try {
      await onCreate({ ...input, idempotencyKey: key });
      lastAttempt.current = null;
      reset(emptyValues);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="form" aria-label="Create payment">
      <div className="field">
        <label htmlFor="amount">Amount (₦)</label>
        <input
          id="amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="5000.00"
          aria-invalid={errors.amount ? 'true' : 'false'}
          aria-describedby={errors.amount ? 'amount-error' : undefined}
          {...register('amount')}
        />
        {errors.amount && (
          <p id="amount-error" role="alert" className="field-error">
            {errors.amount.message}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="reference">Reference</label>
        <input
          id="reference"
          autoComplete="off"
          placeholder="order-1042"
          aria-invalid={errors.reference ? 'true' : 'false'}
          aria-describedby={errors.reference ? 'reference-error' : undefined}
          {...register('reference')}
        />
        {errors.reference && (
          <p id="reference-error" role="alert" className="field-error">
            {errors.reference.message}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="customerEmail">Customer email (optional)</label>
        <input
          id="customerEmail"
          type="email"
          autoComplete="off"
          placeholder="ada@example.com"
          aria-invalid={errors.customerEmail ? 'true' : 'false'}
          aria-describedby={errors.customerEmail ? 'customerEmail-error' : undefined}
          {...register('customerEmail')}
        />
        {errors.customerEmail && (
          <p id="customerEmail-error" role="alert" className="field-error">
            {errors.customerEmail.message}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="description">Description (optional)</label>
        <textarea
          id="description"
          rows={3}
          aria-invalid={errors.description ? 'true' : 'false'}
          aria-describedby={errors.description ? 'description-error' : undefined}
          {...register('description')}
        />
        {errors.description && (
          <p id="description-error" role="alert" className="field-error">
            {errors.description.message}
          </p>
        )}
      </div>

      {serverError && (
        <p role="alert" className="banner banner-error">
          {serverError}
        </p>
      )}

      <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
        {isSubmitting ? 'Creating…' : 'Create payment'}
      </button>
    </form>
  );
}
