import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MerchantProvider } from '../app/MerchantContext';
import { createAppRouter } from '../app/router';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('../api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/client')>();
  return { ...original, api: { GET: get, POST: post, use: vi.fn() } };
});

const created = {
  id: 'pay_new',
  status: 'pending',
  amount: 1250,
  fee: 19,
  net: 1231,
  currency: 'NGN',
  reference: 'order-new',
  customer_email: null,
  description: null,
  created_at: '2026-10-16T10:00:00Z',
};

function renderApp(path: string) {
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
  post.mockReset();
});

describe('Creating a payment from the dashboard', () => {
  it('sends exact kobo and an Idempotency-Key, then the list shows the new payment without a manual refresh', async () => {
    // The list is empty until the payment has been created, then contains it.
    let createdYet = false;
    get.mockImplementation(async () => ({
      data: { data: createdYet ? [created] : [], page: 1, page_size: 10, total: createdYet ? 1 : 0 },
      response: new Response(),
    }));
    post.mockImplementation(async () => {
      createdYet = true;
      return { data: created, response: new Response(null, { status: 201 }) };
    });

    const user = userEvent.setup();
    renderApp('/payments');

    // 1. Start on the (empty) list, as a merchant would.
    expect(await screen.findByText('No payments yet.')).toBeInTheDocument();
    await user.click(screen.getAllByRole('link', { name: /new payment|create a test payment/i })[0] as HTMLElement);

    // 2. Fill and submit the form: 12.5 naira.
    await user.type(await screen.findByLabelText(/amount/i), '12.5');
    await user.type(screen.getByLabelText(/reference/i), 'order-new');
    await user.click(screen.getByRole('button', { name: 'Create payment' }));

    // 3. The API got integer kobo and an idempotency key (through the generated client).
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    const [path, options] = post.mock.calls[0] as [string, { body: Record<string, unknown>; params: { header: Record<string, string> } }];
    expect(path).toBe('/v1/merchant/payments');
    expect(options.body).toMatchObject({ amount: 1250, currency: 'NGN', reference: 'order-new' });
    expect(Number.isInteger(options.body.amount)).toBe(true);
    expect(options.params.header['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);

    // 4. We land back on the list, which already shows the new payment. No reload.
    expect(await screen.findByRole('link', { name: 'order-new' })).toBeInTheDocument();
    expect(screen.getByText('₦12.50')).toBeInTheDocument();
    expect(screen.queryByText('No payments yet.')).not.toBeInTheDocument();
  });

  it('keeps the form and shows the server error when creation fails', async () => {
    post.mockResolvedValue({
      error: { title: 'Duplicate reference', status: 409, detail: "A payment with reference 'order-new' already exists." },
      response: new Response(null, { status: 409 }),
    });
    const user = userEvent.setup();
    renderApp('/payments/new');

    await user.type(await screen.findByLabelText(/amount/i), '12.5');
    await user.type(screen.getByLabelText(/reference/i), 'order-new');
    await user.click(screen.getByRole('button', { name: 'Create payment' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("A payment with reference 'order-new' already exists.");
    expect(screen.getByLabelText(/amount/i)).toHaveValue('12.5');
    expect(screen.getByRole('button', { name: 'Create payment' })).toBeEnabled();
  });
});
