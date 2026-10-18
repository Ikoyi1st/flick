import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api, type PaymentStatus } from '../../api/client';
import { unwrap } from '../../api/unwrap';

export const PAGE_SIZE = 10;

// Every key starts with the merchant id, and the whole cache is cleared when the merchant changes.
export const paymentKeys = {
  all: (merchantId: string) => ['payments', merchantId] as const,
  list: (merchantId: string, status: PaymentStatus | undefined, page: number) =>
    ['payments', merchantId, 'list', { status: status ?? null, page }] as const,
  detail: (merchantId: string, id: string) => ['payments', merchantId, 'detail', id] as const,
};

export function paymentListOptions(merchantId: string, status: PaymentStatus | undefined, page: number) {
  return queryOptions({
    queryKey: paymentKeys.list(merchantId, status, page),
    queryFn: () =>
      unwrap(api.GET('/v1/merchant/payments', { params: { query: { status, page, page_size: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  });
}

export function paymentDetailOptions(merchantId: string, id: string) {
  return queryOptions({
    queryKey: paymentKeys.detail(merchantId, id),
    queryFn: () => unwrap(api.GET('/v1/merchant/payments/{id}', { params: { path: { id } } })),
  });
}
