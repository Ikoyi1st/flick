import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MerchantProvider } from '../app/MerchantContext';
import { createAppRouter } from '../app/router';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/client')>();
  return { ...original, api: { GET: get, POST: vi.fn(), use: vi.fn() } };
});

const payments = [
  {
    id: 'pay_1',
    status: 'succeeded',
    amount: 500_000,
    fee: 7_500,
    net: 492_500,
    currency: 'NGN',
    reference: 'order-1042',
    customer_email: 'ada@example.com',
    description: null,
    created_at: '2026-10-19T10:00:00Z',
  },
  {
    id: 'pay_2',
    status: 'pending',
    amount: 125_000,
    fee: 1_875,
    net: 123_125,
    currency: 'NGN',
    reference: 'order-1043',
    customer_email: 'chidi@example.com',
    description: null,
    created_at: '2026-10-19T09:00:00Z',
  },
];

function renderDashboard() {
  const router = createAppRouter(createMemoryHistory({ initialEntries: ['/'] }));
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

describe('Dashboard overview', () => {
  it('shows accurate summaries and filters recent payments', async () => {
    get.mockResolvedValue({
      data: { data: payments, page: 1, page_size: 10, total: 2 },
      response: new Response(),
    });
    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findByText('₦6,250.00')).toBeInTheDocument();
    expect(screen.getByText('₦5,000.00')).toBeInTheDocument();
    expect(screen.getByText('₦4,925.00')).toBeInTheDocument();
    expect(screen.getByText('In the latest 2 payments')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'order-1042', exact: true })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'order-1043', exact: true })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Succeeded' }));

    expect(screen.getByRole('link', { name: 'order-1042', exact: true })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'order-1043', exact: true })).not.toBeInTheDocument();
  });

  it('supports searching and expanding or collapsing the sidebar', async () => {
    get.mockResolvedValue({
      data: { data: payments, page: 1, page_size: 10, total: 2 },
      response: new Response(),
    });
    const user = userEvent.setup();
    renderDashboard();

    await screen.findByRole('link', { name: 'order-1042', exact: true });
    await user.type(screen.getByRole('searchbox', { name: 'Search recent payments' }), 'chidi');

    expect(screen.getByRole('link', { name: 'order-1043', exact: true })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'order-1042', exact: true })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true');
  });
});
