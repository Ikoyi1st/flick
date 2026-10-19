import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { api } from '../api/client';
import { unwrap } from '../api/unwrap';
import { useMerchant } from '../app/MerchantContext';
import { CreatePaymentForm, type NewPaymentInput } from '../features/payments/CreatePaymentForm';
import { paymentKeys } from '../features/payments/queries';

export function NewPaymentPage() {
  const { merchant } = useMerchant();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function createPayment(input: NewPaymentInput): Promise<void> {
    await unwrap(
      api.POST('/v1/merchant/payments', {
        params: { header: { 'Idempotency-Key': input.idempotencyKey } },
        body: {
          amount: input.amountKobo,
          currency: 'NGN',
          reference: input.reference,
          customer_email: input.customerEmail,
          description: input.description,
        },
      }),
    );

    // Mark every cached list stale and wait for the refetch, so the list is already up to date when we land on it.
    await queryClient.invalidateQueries({ queryKey: paymentKeys.all(merchant.id) });
    await navigate({ to: '/payments', search: { page: 1 } });
  }

  return (
    <section aria-labelledby="new-payment-heading">
      <p>
        <Link to="/payments" search={{ page: 1 }} className="back-link">
          ← Back to payments
        </Link>
      </p>
      <h1 id="new-payment-heading">New test payment</h1>
      <p className="muted">Creates a pending payment for {merchant.name}. Fee is 1.5%, capped at ₦2,000.</p>
      <CreatePaymentForm onCreate={createPayment} />
    </section>
  );
}
