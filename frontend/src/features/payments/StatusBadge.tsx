import type { PaymentStatus } from '../../api/client';

const LABELS: Record<PaymentStatus, string> = {
  pending: 'Pending',
  succeeded: 'Succeeded',
  failed: 'Failed',
  expired: 'Expired',
};

/** The text label is always shown, so status never relies on colour alone. */
export function StatusBadge({ status }: { status: PaymentStatus }) {
  return <span className={`badge badge-${status}`}>{LABELS[status]}</span>;
}
