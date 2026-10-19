import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { PAYMENT_STATUSES, type PaymentStatus } from '../api/client';
import { useMerchant } from '../app/MerchantContext';
import { PAGE_SIZE, paymentListOptions } from '../features/payments/queries';
import { StatusBadge } from '../features/payments/StatusBadge';
import { formatDateTime } from '../lib/format';
import { formatNaira } from '../lib/money';

const FILTERS: { label: string; value: PaymentStatus | undefined }[] = [
  { label: 'All payments', value: undefined },
  ...PAYMENT_STATUSES.map((s) => ({ label: `${s[0]?.toUpperCase()}${s.slice(1)}`, value: s })),
];

export function PaymentsListPage() {
  const { merchant } = useMerchant();
  const { status, page } = useSearch({ from: '/payments' });
  const navigate = useNavigate({ from: '/payments' });
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useQuery(
    paymentListOptions(merchant.id, status, page),
  );

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <section aria-labelledby="payments-heading">
      <div className="page-header">
        <div>
          <h1 id="payments-heading">Payments</h1>
          <p className="muted">{merchant.name} · every payment, newest first</p>
        </div>
        <Link to="/payments/new" className="btn btn-primary">
          New payment
        </Link>
      </div>

      <div className="toolbar">
        <div className="seg" role="group" aria-label="Filter by status">
          {FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              className="seg-btn"
              aria-pressed={status === filter.value}
              onClick={() => void navigate({ search: { status: filter.value, page: 1 } })}
            >
              {filter.label}
            </button>
          ))}
        </div>
        {isFetching && !isPending && <span className="muted">Updating…</span>}
      </div>

      {isPending && (
        <div role="status" aria-live="polite" className="state state-loading">
          <span className="spinner" aria-hidden="true" /> Loading payments…
        </div>
      )}

      {isError && (
        <div role="alert" className="state state-error">
          <p>
            <strong>Couldn’t load payments.</strong> {error instanceof Error ? error.message : 'Please try again.'}
          </p>
          <button type="button" className="btn" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      )}

      {data && data.data.length === 0 && (
        <div className="state state-empty">
          <p>
            <strong>{status ? `No ${status} payments.` : 'No payments yet.'}</strong>
          </p>
          <p className="muted">
            {status ? 'Try a different status filter.' : 'Create a test payment to see it here.'}
          </p>
          {!status && (
            <Link to="/payments/new" className="btn btn-primary">
              Create a test payment
            </Link>
          )}
        </div>
      )}

      {data && data.data.length > 0 && (
        <>
          <div className="table-wrap" aria-busy={isPlaceholderData}>
            <table>
              <caption className="sr-only">Payments, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Payment</th>
                  <th scope="col">Customer</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Date</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <span className="cell-main">
                        <Link to="/payments/$paymentId" params={{ paymentId: payment.id }}>
                          {payment.reference}
                        </Link>
                      </span>
                      <span className="cell-sub mono">{payment.id}</span>
                    </td>
                    <td>{payment.customer_email ?? <span className="muted">—</span>}</td>
                    <td className="num">
                      <span className="cell-main">{formatNaira(payment.amount)}</span>
                      <span className="cell-sub">
                        Fee <span>{formatNaira(payment.fee)}</span>
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={payment.status} />
                    </td>
                    <td>{formatDateTime(payment.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <nav className="pagination" aria-label="Pagination">
            <span>
              Page {data.page} of {totalPages} · {data.total} payment{data.total === 1 ? '' : 's'}
            </span>
            <span className="button-row">
              <button
                type="button"
                className="btn"
                disabled={page <= 1}
                onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page - 1 }) })}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn"
                disabled={page >= totalPages}
                onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}
              >
                Next
              </button>
            </span>
          </nav>
          <p className="sr-only">{PAGE_SIZE} payments per page</p>
        </>
      )}
    </section>
  );
}
