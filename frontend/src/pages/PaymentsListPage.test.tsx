import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MerchantProvider } from '../app/MerchantContext';
import { createAppRouter } from '../app/router';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/client')>();
  return { ...original, api: { GET: get, POST: vi.fn(), use: vi.fn() } };
});

const payment = (overrides: Record<string, unknown> = {}) => ({
  id: 'pay_1',
  status: 'pending',
  amount: 500_000,
  fee: 7_500,
  net: 492_500,
  currency: 'NGN',
  reference: 'order-1042',
  customer_email: null,
  description: null,
  created_at: '2026-10-16T10:00:00Z',
  ...overrides,
});

const listResponse = (data: unknown[], total = data.length) => ({
  data: { data, page: 1, page_size: 10, total },
  response: new Response(),
});

function renderList(path = '/') {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MerchantProvider>
        <RouterProvider router={router} />
      </MerchantProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  get.mockReset();
});

describe('Payments list', () => {
  it('shows a loading state, then the payments with naira-formatted amounts', async () => {
    let resolve!: (value: unknown) => void;
    get.mockReturnValue(new Promise((r) => (resolve = r)));
    renderList();

    expect(await screen.findByRole('status')).toHaveTextContent('Loading payments');

    resolve(listResponse([payment()]));

    const row = (await screen.findByRole('link', { name: 'order-1042' })).closest('tr') as HTMLElement;
    expect(within(row).getByText('₦5,000.00')).toBeInTheDocument();
    expect(within(row).getByText('₦75.00')).toBeInTheDocument();
    expect(within(row).getByText('₦4,925.00')).toBeInTheDocument();
    expect(within(row).getByText('Pending')).toBeInTheDocument();
    expect(screen.queryByText(/Loading payments/)).not.toBeInTheDocument();
  });

  it('shows an empty state when there are no payments', async () => {
    get.mockResolvedValue(listResponse([]));
    renderList();

    expect(await screen.findByText('No payments yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create a test payment' })).toBeInTheDocument();
  });

  it('shows an error state with a working retry', async () => {
    get.mockResolvedValueOnce({
      error: { title: 'Internal Server Error', status: 500, detail: 'The database is unavailable.' },
      response: new Response(null, { status: 500 }),
    });
    const user = userEvent.setup();
    renderList();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t load payments.');
    expect(alert).toHaveTextContent('The database is unavailable.');

    get.mockResolvedValueOnce(listResponse([payment()]));
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('link', { name: 'order-1042' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a network failure as an error, not a blank screen', async () => {
    get.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderList();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  });

  it('requests only the chosen status when the filter changes, and resets to page 1', async () => {
    get.mockResolvedValue(listResponse([payment()]));
    const user = userEvent.setup();
    renderList('/?page=2');

    await screen.findByRole('link', { name: 'order-1042' });
    expect(get).toHaveBeenLastCalledWith(
      '/v1/merchant/payments',
      expect.objectContaining({ params: { query: expect.objectContaining({ page: 2, status: undefined }) } }),
    );

    await user.selectOptions(screen.getByLabelText('Status'), 'succeeded');

    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith(
        '/v1/merchant/payments',
        expect.objectContaining({ params: { query: expect.objectContaining({ page: 1, status: 'succeeded' }) } }),
      ),
    );
  });

  it('explains an empty filtered result', async () => {
    get.mockResolvedValue(listResponse([]));
    renderList('/?status=failed');

    expect(await screen.findByText('No failed payments.')).toBeInTheDocument();
  });

  it('paginates: disables Previous on the first page and moves to the next page', async () => {
    get.mockResolvedValue({
      data: { data: [payment()], page: 1, page_size: 10, total: 25 },
      response: new Response(),
    });
    const user = userEvent.setup();
    renderList();

    expect(await screen.findByText(/Page 1 of 3/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith(
        '/v1/merchant/payments',
        expect.objectContaining({ params: { query: expect.objectContaining({ page: 2 }) } }),
      ),
    );
  });
});
