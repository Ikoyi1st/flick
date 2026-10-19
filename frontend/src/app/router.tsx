import { createRootRoute, createRoute, createRouter, type RouterHistory } from '@tanstack/react-router';
import { PAYMENT_STATUSES, type PaymentStatus } from '../api/client';
import { NewPaymentPage } from '../pages/NewPaymentPage';
import { DashboardPage } from '../pages/DashboardPage';
import { DevelopersPage } from '../pages/DevelopersPage';
import { PaymentDetailPage } from '../pages/PaymentDetailPage';
import { PaymentsListPage } from '../pages/PaymentsListPage';
import { Layout } from './Layout';

interface ListSearch {
  status?: PaymentStatus;
  page: number;
}

function parseListSearch(search: Record<string, unknown>): ListSearch {
  const status = PAYMENT_STATUSES.find((s) => s === search.status);
  const page = Number(search.page);
  return { status, page: Number.isInteger(page) && page >= 1 ? page : 1 };
}

const rootRoute = createRootRoute({ component: Layout });

const listRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payments',
  validateSearch: parseListSearch,
  component: PaymentsListPage,
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: DashboardPage,
});

const developersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/developers',
  component: DevelopersPage,
});

const newPaymentRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payments/new',
  component: NewPaymentPage,
});

const paymentDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payments/$paymentId',
  component: PaymentDetailPage,
});

const routeTree = rootRoute.addChildren([dashboardRoute, listRoute, developersRoute, newPaymentRoute, paymentDetailRoute]);

/** A factory so tests can mount the real routes on an in-memory history. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history, defaultPreload: 'intent' });
}

export const router = createAppRouter();

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
