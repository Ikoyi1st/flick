import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { PAYMENT_STATUSES, type PaymentStatus } from '../api/client';
import { useMerchant } from '../app/MerchantContext';
import { PAGE_SIZE, paymentListOptions } from '../features/payments/queries';
import { StatusBadge } from '../features/payments/StatusBadge';
import { formatDateTime } from '../lib/format';
import { formatNaira } from '../lib/money';

export function PaymentsListPage() {
  const { merchant } = useMerchant();
  const { status, page } = useSearch({ from: '/' });
  const navigate = useNavigate({ from: '/' });
  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } = useQuery(
    paymentListOptions(merchant.id, status, page),
  );

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <section aria-labelledby="payments-heading">
      <div className="page-header">
        <h1 id="payments-heading">Payments</h1>
        <Link to="/payments/new" className="btn btn-primary">
          New payment
        </Link>
      </div>

      <div className="toolbar">
        <label htmlFor="status-filter">Status</label>
        <select
          id="status-filter"
          value={status ?? ''}
          onChange={(event) => {
            const value = event.target.value as PaymentStatus | '';
            void navigate({ search: { status: value === '' ? undefined : value, page: 1 } });
          }}
        >
          <option value="">All statuses</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0]?.toUpperCase()}
              {s.slice(1)}
            </option>
          ))}
        </select>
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
                  <th scope="col">Reference</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                  <th scope="col" className="num">
                    Fee
                  </th>
                  <th scope="col" className="num">
                    Net
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <Link to="/payments/$paymentId" params={{ paymentId: payment.id }}>
                        {payment.reference}
                      </Link>
                    </td>
                    <td className="num">{formatNaira(payment.amount)}</td>
                    <td className="num">{formatNaira(payment.fee)}</td>
                    <td className="num">{formatNaira(payment.net)}</td>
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
            <button
              type="button"
              className="btn"
              disabled={page <= 1}
              onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page - 1 }) })}
            >
              Previous
            </button>
            <span>
              Page {data.page} of {totalPages} · {data.total} payment{data.total === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              className="btn"
              disabled={page >= totalPages}
              onClick={() => void navigate({ search: (prev) => ({ ...prev, page: page + 1 }) })}
            >
              Next
            </button>
          </nav>
          <p className="sr-only">{PAGE_SIZE} payments per page</p>
        </>
      )}
    </section>
  );
}
