import type { ProblemDetails } from './client';

/** An error response from the API (RFC 7807 problem details) or a failed request. */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors: Record<string, string[]> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function isProblem(value: unknown): value is ProblemDetails {
  return typeof value === 'object' && value !== null;
}

/** Turns an openapi-fetch result into its data, or throws an {@link ApiError} built from the problem details. */
export async function unwrap<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result;
  try {
    result = await request;
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }

  const { data, error, response } = result;
  if (error !== undefined || data === undefined) {
    const problem = isProblem(error) ? error : undefined;
    const fieldErrors = problem?.errors ?? {};
    const firstFieldError = Object.values(fieldErrors)[0]?.[0];
    const message = problem?.detail ?? firstFieldError ?? problem?.title ?? `Request failed (${response.status})`;
    throw new ApiError(response.status, message, fieldErrors);
  }

  return data;
}
