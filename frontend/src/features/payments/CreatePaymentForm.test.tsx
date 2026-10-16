import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CreatePaymentForm, type NewPaymentInput } from './CreatePaymentForm';

async function fill(user: ReturnType<typeof userEvent.setup>, fields: { amount?: string; reference?: string; email?: string }) {
  if (fields.amount !== undefined) await user.type(screen.getByLabelText(/amount/i), fields.amount);
  if (fields.reference !== undefined) await user.type(screen.getByLabelText(/reference/i), fields.reference);
  if (fields.email !== undefined) await user.type(screen.getByLabelText(/customer email/i), fields.email);
}

const submitButton = () => screen.getByRole('button', { name: /create payment|creating/i });

describe('CreatePaymentForm', () => {
  it('converts the naira amount to exact kobo (12.5 -> 1250)', async () => {
    const onCreate = vi.fn<(input: NewPaymentInput) => Promise<void>>().mockResolvedValue();
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await fill(user, { amount: '12.5', reference: 'order-1' });
    await user.click(submitButton());

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(onCreate.mock.calls[0]?.[0]).toMatchObject({ amountKobo: 1250, reference: 'order-1' });
  });

  it('passes exact kobo for amounts that floating point gets wrong (19.99 -> 1999)', async () => {
    const onCreate = vi.fn<(input: NewPaymentInput) => Promise<void>>().mockResolvedValue();
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await fill(user, { amount: '19.99', reference: 'order-2' });
    await user.click(submitButton());

    await waitFor(() => expect(onCreate).toHaveBeenCalled());
    expect(onCreate.mock.calls[0]?.[0].amountKobo).toBe(1999);
  });

  it('shows validation errors and does not submit invalid input', async () => {
    const onCreate = vi.fn<(input: NewPaymentInput) => Promise<void>>().mockResolvedValue();
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await user.click(submitButton());

    expect(await screen.findByText('Enter an amount')).toBeInTheDocument();
    expect(screen.getByText('Enter a reference')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it.each([
    ['12.345', 'Use at most 2 decimal places'],
    ['0.5', 'The minimum amount is ₦1.00'],
    ['10000001', 'The maximum amount is ₦10,000,000.00'],
    ['abc', 'Enter a valid amount, for example 1500 or 1500.50'],
  ])('rejects amount %s with "%s"', async (amount, message) => {
    const onCreate = vi.fn<(input: NewPaymentInput) => Promise<void>>().mockResolvedValue();
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await fill(user, { amount, reference: 'order-3' });
    await user.click(submitButton());

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('rejects an invalid customer email', async () => {
    const onCreate = vi.fn<(input: NewPaymentInput) => Promise<void>>().mockResolvedValue();
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await fill(user, { amount: '10', reference: 'order-4', email: 'nope' });
    await user.click(submitButton());

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('double-clicking submit creates only one payment', async () => {
    let resolve!: () => void;
    const pending = new Promise<void>((r) => {
      resolve = r;
    });
    const onCreate = vi.fn<(input: NewPaymentInput) => Promise<void>>().mockReturnValue(pending);
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await fill(user, { amount: '5000', reference: 'order-5' });
    await user.dblClick(submitButton());

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect(submitButton()).toBeDisabled();

    resolve();
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('retrying the same payload after a failure reuses the idempotency key; an edited payload gets a new one', async () => {
    const onCreate = vi
      .fn<(input: NewPaymentInput) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Could not reach the server.'))
      .mockRejectedValueOnce(new Error('Could not reach the server.'))
      .mockResolvedValue();
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await fill(user, { amount: '5000', reference: 'order-6' });
    await user.click(submitButton());
    expect(await screen.findByText('Could not reach the server.')).toBeInTheDocument();

    await user.click(submitButton()); // same payload: same key
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(2));

    await user.type(screen.getByLabelText(/reference/i), '-edited'); // different payload: new key
    await user.click(submitButton());
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(3));

    const keys = onCreate.mock.calls.map((call) => call[0].idempotencyKey);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('clears the form after a successful submit', async () => {
    const onCreate = vi.fn<(input: NewPaymentInput) => Promise<void>>().mockResolvedValue();
    const user = userEvent.setup();
    render(<CreatePaymentForm onCreate={onCreate} />);

    await fill(user, { amount: '100', reference: 'order-7' });
    await user.click(submitButton());

    await waitFor(() => expect(screen.getByLabelText(/amount/i)).toHaveValue(''));
    expect(screen.getByLabelText(/reference/i)).toHaveValue('');
  });
});
