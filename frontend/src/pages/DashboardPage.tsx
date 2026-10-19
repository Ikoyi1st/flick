import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import type { Payment, PaymentStatus } from '../api/client';
import { useMerchant } from '../app/MerchantContext';
import { paymentListOptions } from '../features/payments/queries';
import { StatusBadge } from '../features/payments/StatusBadge';
import { formatDateTime } from '../lib/format';
import { formatNaira } from '../lib/money';

const filters: { label: string; value: PaymentStatus | undefined }[] = [
  { label: 'All payments', value: undefined },
  { label: 'Succeeded', value: 'succeeded' },
  { label: 'Pending', value: 'pending' },
  { label: 'Failed', value: 'failed' },
  { label: 'Expired', value: 'expired' },
];

function sumPayments(payments: Payment[], select: (payment: Payment) => number): number {
  return payments.reduce((total, payment) => total + select(payment), 0);
}

export function DashboardPage() {
  const { merchant } = useMerchant();
  const [status, setStatus] = useState<PaymentStatus | undefined>();
  const [search, setSearch] = useState('');
  const { data, isPending, isError, error, refetch } = useQuery(paymentListOptions(merchant.id, undefined, 1));
  const payments = data?.data ?? [];
  const visiblePayments = useMemo(
    () =>
      payments.filter((payment) => {
        const matchesStatus = status === undefined || payment.status === status;
        const query = search.trim().toLocaleLowerCase();
        const matchesSearch =
          query.length === 0 ||
          payment.reference.toLocaleLowerCase().includes(query) ||
          payment.id.toLocaleLowerCase().includes(query) ||
          (payment.customer_email?.toLocaleLowerCase().includes(query) ?? false);
        return matchesStatus && matchesSearch;
      }),
    [payments, search, status],
  );
  const volume = sumPayments(payments, (payment) => payment.amount);
  const successfulPayments = payments.filter((payment) => payment.status === 'succeeded');
  const netRevenue = sumPayments(successfulPayments, (payment) => payment.net);

  return (
    <section className="dashboard-page" aria-labelledby="dashboard-heading">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">Payments</p>
          <h1 id="dashboard-heading">Good morning, {merchant.name.split(/\s+/)[0]}</h1>
          <p className="dashboard-subtitle">Keep an eye on your payment activity and cash flow.</p>
        </div>
        <Link to="/payments/new" className="btn btn-primary create-payment-btn">
          <span aria-hidden="true">＋</span> Create payment
        </Link>
      </div>

      <div className="metric-grid" aria-label="Payment summary">
        <article className="metric-card">
          <div className="metric-label">{data ? `Volume in latest ${data.data.length}` : 'Latest payment volume'}</div>
          <span className="metric-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M3 8h14M7 12h2" /></svg>
          </span>
          <strong className="metric-value">{data ? formatNaira(volume) : '—'}</strong>
          <span className="metric-note">{data ? 'Most recent payments' : 'Loading payment summary'}</span>
        </article>
        <article className="metric-card">
          <div className="metric-label">Successful payments</div>
          <span className="metric-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20"><path d="M10 2.5 16 5v4.7c0 3.7-2.6 6.2-6 7.8-3.4-1.6-6-4.1-6-7.8V5l6-2.5Z" /><path d="m7.5 9.8 1.7 1.7 3.4-3.6" /></svg>
          </span>
          <strong className="metric-value">{data ? successfulPayments.length : '—'}</strong>
          <span className="metric-note">{data ? `In the latest ${payments.length} payments` : 'Loading payment summary'}</span>
        </article>
        <article className="metric-card">
          <div className="metric-label">Net revenue</div>
          <span className="metric-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20"><path d="M5 14 14 5M6 5h8v8" /></svg>
          </span>
          <strong className="metric-value">{data ? formatNaira(netRevenue) : '—'}</strong>
          <span className="metric-note">{data ? 'After fees · latest payments' : 'Loading payment summary'}</span>
        </article>
      </div>

      <section className="recent-panel" aria-labelledby="recent-payments-heading">
        <div className="recent-panel-heading">
          <div>
            <h2 id="recent-payments-heading">Recent payments</h2>
            <p className="muted">View and manage your latest payment activity.</p>
          </div>
          <Link to="/payments" search={{ page: 1 }} className="btn btn-quiet">View all payments <span aria-hidden="true">→</span></Link>
        </div>
        <div className="recent-toolbar">
          <label className="search-field">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.25" /><path d="m12.5 12.5 4 4" /></svg>
            <span className="sr-only">Search recent payments</span>
            <input
              type="search"
              placeholder="Search by reference or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="dashboard-filters" role="group" aria-label="Filter recent payments by status">
            {filters.map((filter) => (
              <button
                key={filter.label}
                type="button"
                className="dashboard-filter"
                aria-pressed={status === filter.value}
                onClick={() => setStatus(filter.value)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {isPending && (
          <div role="status" aria-live="polite" className="dashboard-state">
            <span className="spinner" aria-hidden="true" /> Loading your latest payments…
          </div>
        )}
        {isError && (
          <div role="alert" className="dashboard-state dashboard-error">
            <p><strong>Couldn’t load your overview.</strong> {error instanceof Error ? error.message : 'Please try again.'}</p>
            <button type="button" className="btn" onClick={() => void refetch()}>Try again</button>
          </div>
        )}
        {data && payments.length === 0 && (
          <div className="dashboard-state">
            <strong>No payments yet.</strong>
            <p className="muted">Create a test payment to see activity here.</p>
            <Link to="/payments/new" className="btn btn-primary">Create a test payment</Link>
          </div>
        )}
        {data && payments.length > 0 && visiblePayments.length === 0 && (
          <div className="dashboard-state">
            <strong>No matching payments.</strong>
            <p className="muted">Try another status or search term.</p>
          </div>
        )}
        {visiblePayments.length > 0 && (
          <div className="table-wrap dashboard-table-wrap">
            <table className="dashboard-table">
              <caption className="sr-only">Recent payments, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Payment</th>
                  <th scope="col">Customer</th>
                  <th scope="col" className="num">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Date</th>
                  <th scope="col"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {visiblePayments.slice(0, 5).map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <span className="payment-cell-icon" aria-hidden="true">
                        <svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M3 8h14" /></svg>
                      </span>
                      <span className="cell-main">
                        <Link to="/payments/$paymentId" params={{ paymentId: payment.id }}>{payment.reference}</Link>
                      </span>
                      <span className="cell-sub mono">{payment.id}</span>
                    </td>
                    <td>{payment.customer_email ?? <span className="muted">—</span>}</td>
                    <td className="num">
                      <span className="cell-main">{formatNaira(payment.amount)}</span>
                      <span className="cell-sub">Fee {formatNaira(payment.fee)}</span>
                    </td>
                    <td><StatusBadge status={payment.status} /></td>
                    <td>{formatDateTime(payment.created_at)}</td>
                    <td>
                      <Link
                        to="/payments/$paymentId"
                        params={{ paymentId: payment.id }}
                        className="row-detail-link"
                        aria-label={`View ${payment.reference}`}
                      >
                        <span aria-hidden="true">›</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {data && <p className="dashboard-footnote">Summary figures reflect the latest {payments.length} payments shown in this view.</p>}
    </section>
  );
}
