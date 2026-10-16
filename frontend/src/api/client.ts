import createClient, { type Middleware } from 'openapi-fetch';
import type { components, paths } from './schema';

export type Payment = components['schemas']['Payment'];
export type PaymentDetail = components['schemas']['PaymentDetail'];
export type PaymentStatus = components['schemas']['PaymentStatus'];
export type ProblemDetails = components['schemas']['ProblemDetails'];

export const PAYMENT_STATUSES: readonly PaymentStatus[] = ['pending', 'succeeded', 'failed', 'expired'];

let dashboardToken: string | null = null;

/** Sets the dashboard token sent with every request. (Real auth is out of scope; see DECISIONS.md.) */
export function setDashboardToken(token: string | null): void {
  dashboardToken = token;
}

const auth: Middleware = {
  onRequest({ request }) {
    if (dashboardToken) {
      request.headers.set('Authorization', `Bearer ${dashboardToken}`);
    }
    return request;
  },
};

/** The only way the app talks to the API: a client typed by the generated `paths` from openapi.yaml. */
export const api = createClient<paths>({
  baseUrl: typeof location === 'undefined' ? 'http://localhost' : location.origin,
});
api.use(auth);
