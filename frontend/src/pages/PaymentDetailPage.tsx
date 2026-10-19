import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { api } from '../api/client';
import { unwrap } from '../api/unwrap';
import { useMerchant } from '../app/MerchantContext';
import { paymentDetailOptions, paymentKeys } from '../features/payments/queries';
import { StatusBadge } from '../features/payments/StatusBadge';
import { formatDateTime } from '../lib/format';
import { formatNaira } from '../lib/money';

type SimulatedEvent = 'charge.succeeded' | 'charge.failed';

export function PaymentDetailPage() {
  const { merchant } = useMerchant();
  const { paymentId } = useParams({ from: '/payments/$paymentId' });
  const queryClient = useQueryClient();
  const { data: payment, isPending, isError, error, refetch } = useQuery(paymentDetailOptions(merchant.id, paymentId));

  const simulate = useMutation({
    mutationFn: (event: SimulatedEvent) =>
      unwrap(api.POST('/v1/dev/payments/{id}/simulate-callback', { params: { path: { id: paymentId } }, body: { event } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: paymentKeys.all(merchant.id) }),
  });

  return (
    <section aria-labelledby="payment-heading">
      <p>
        <Link to="/payments" search={{ page: 1 }} className="back-link">
          ← Back to payments
        </Link>
      </p>

      {isPending && (
        <div role="status" aria-live="polite" className="state state-loading">
          <span className="spinner" aria-hidden="true" /> Loading payment…
        </div>
      )}

      {isError && (
        <div role="alert" className="state state-error">
          <p>
            <strong>Couldn’t load this payment.</strong> {error instanceof Error ? error.message : 'Please try again.'}
          </p>
          <button type="button" className="btn" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      )}

      {payment && (
        <>
          <div className="page-header">
            <h1 id="payment-heading">{payment.reference}</h1>
            <StatusBadge status={payment.status} />
          </div>

          <dl className="details">
            <div>
              <dt>Payment ID</dt>
              <dd className="mono">{payment.id}</dd>
            </div>
            <div>
              <dt>Amount</dt>
              <dd>{formatNaira(payment.amount)}</dd>
            </div>
            <div>
              <dt>Flick fee</dt>
              <dd>{formatNaira(payment.fee)}</dd>
            </div>
            <div>
              <dt>Net to merchant</dt>
              <dd>{formatNaira(payment.net)}</dd>
            </div>
            <div>
              <dt>Customer email</dt>
              <dd>{payment.customer_email ?? '—'}</dd>
            </div>
            <div>
              <dt>Description</dt>
              <dd>{payment.description ?? '—'}</dd>
            </div>
            <div>
              <dt>Processor reference</dt>
              <dd className="mono">{payment.processor_ref ?? '—'}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{formatDateTime(payment.created_at)}</dd>
            </div>
          </dl>

          <h2>Status history</h2>
          <ol className="timeline" aria-label="Status history">
            {payment.status_history.map((entry, index) => (
              <li key={`${entry.created_at}-${index}`}>
                <div className="timeline-head">
                  <StatusBadge status={entry.to_status} />
                  <time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time>
                </div>
                <p className="muted">
                  {entry.from_status ? `${entry.from_status} → ${entry.to_status}` : 'created as pending'} · {entry.cause}
                </p>
              </li>
            ))}
          </ol>

          {import.meta.env.DEV && (
            <aside className="dev-panel" aria-label="Processor simulator (development only)">
              <h2>Processor simulator</h2>
              <p className="muted">
                Development only. Fires a correctly signed callback, exactly as the card processor would. Try firing a
                second, different result to see the state machine reject it.
              </p>
              <div className="button-row">
                <button type="button" className="btn" disabled={simulate.isPending} onClick={() => simulate.mutate('charge.succeeded')}>
                  Simulate charge.succeeded
                </button>
                <button type="button" className="btn" disabled={simulate.isPending} onClick={() => simulate.mutate('charge.failed')}>
                  Simulate charge.failed
                </button>
              </div>
              {simulate.isSuccess && (
                <p role="status" className="banner banner-ok">
                  {simulate.data.duplicate ? 'Duplicate callback: nothing changed.' : `Payment is now ${simulate.data.status}.`}
                </p>
              )}
              {simulate.isError && (
                <p role="alert" className="banner banner-error">
                  {simulate.error instanceof Error ? simulate.error.message : 'The callback was rejected.'}
                </p>
              )}
            </aside>
          )}
        </>
      )}
    </section>
  );
}
