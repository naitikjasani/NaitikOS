/**
 * The typed client for the auth endpoints.
 *
 * §7.3: services are "plain TypeScript, no React. Coordinates API calls,
 * invokes `core` domain functions, handles multi-step flows. Directly unit
 * testable."
 *
 * Every request goes through {@link authFetch}, which is the single place the
 * CSRF header is attached. A handler-by-handler `fetch` would mean the token is
 * attached four times and forgotten once — and the fifth endpoint would fail in
 * a way that looks like a server bug.
 */

import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '@naitikos/api';
import type { SessionEnvelope } from '@naitikos/api';

/** A failure the UI can render. Never carries provider detail. */
export type AuthClientError = {
  readonly code: string;
  readonly message: string;
  readonly status: number;
  /** Set on 403 when re-authenticating would help (§5.4). */
  readonly stepUpRequired?: boolean;
  readonly retryAfterSeconds?: number;
  /**
   * The server's correlation id (§5.12: "every error response carries a stable
   * machine-readable `code`, a human `message`, and a `traceId`").
   *
   * Dropped in an earlier version of this function, which meant the one failure
   * where the message is deliberately contentless — the 500, which says nothing
   * beyond "the details are in the server log" — gave the operator no way to
   * find that log entry. `ErrorState` has a slot for it and `app/error.tsx`
   * fills it; this path is the one that was silently not.
   */
  readonly traceId?: string;
};

/**
 * Read the CSRF token from the cookie.
 *
 * Readable by script by design — the double-submit scheme requires it, and the
 * token is not a credential. See `CSRF_COOKIE_OPTIONS` for the full argument.
 */
function readCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;

  const match = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${CSRF_COOKIE_NAME}=`));

  return match === undefined ? null : decodeURIComponent(match.slice(CSRF_COOKIE_NAME.length + 1));
}

async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');

  const token = readCsrfToken();
  if (token !== null) headers.set(CSRF_HEADER_NAME, token);

  return fetch(path, {
    ...init,
    headers,
    // Cookies are the session. Without this, cross-origin defaults would drop
    // them and every request would look signed out.
    credentials: 'same-origin',
    // §5.6: personal data is never cached.
    cache: 'no-store',
  });
}

/** Normalise any failure response into a renderable error. */
async function toClientError(response: Response): Promise<AuthClientError> {
  const fallback: AuthClientError = {
    code: 'unknown_error',
    message: 'Something went wrong. Try again.',
    status: response.status,
  };

  try {
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null || !('error' in body)) return fallback;

    const error = (body as { error: Record<string, unknown> }).error;
    /*
     * `Retry-After` is allowed to be either delta-seconds or an HTTP-date
     * (RFC 9110 §10.2.3). We only ever emit the former, but a proxy in front of
     * this app may not, and `Number('Wed, 21 Oct 2026 07:28:00 GMT')` is `NaN`
     * — which used to reach the form as "Try again in NaN minute(s)". Anything
     * that does not parse as a positive count is simply absent, and the caller
     * falls back to the message.
     */
    const retryAfterHeader = response.headers.get('Retry-After');
    const retryAfterParsed = retryAfterHeader === null ? Number.NaN : Number(retryAfterHeader);
    const retryAfter =
      Number.isFinite(retryAfterParsed) && retryAfterParsed > 0 ? retryAfterParsed : null;

    return {
      code: typeof error['code'] === 'string' ? error['code'] : fallback.code,
      message: typeof error['message'] === 'string' ? error['message'] : fallback.message,
      status: response.status,
      ...(typeof error['stepUpRequired'] === 'boolean'
        ? { stepUpRequired: error['stepUpRequired'] }
        : {}),
      ...(typeof error['traceId'] === 'string' ? { traceId: error['traceId'] } : {}),
      ...(retryAfter === null ? {} : { retryAfterSeconds: retryAfter }),
    };
  } catch {
    // A non-JSON body — a proxy error page, most likely.
    return fallback;
  }
}

export type SignInResult =
  | { readonly ok: true; readonly redirectTo: string }
  | { readonly ok: false; readonly error: AuthClientError };

export async function signIn(input: {
  email: string;
  password: string;
  // `| undefined` explicitly: `exactOptionalPropertyTypes` distinguishes an
  // absent key from a present-but-undefined one, and Zod's inferred optional
  // produces the latter.
  redirectTo?: string | undefined;
}): Promise<SignInResult> {
  const response = await authFetch('/api/auth/sign-in', {
    method: 'POST',
    body: JSON.stringify(input),
  });

  if (!response.ok) return { ok: false, error: await toClientError(response) };

  const body = (await response.json()) as { redirectTo: string };
  return { ok: true, redirectTo: body.redirectTo };
}

export async function signOut(): Promise<{ ok: boolean }> {
  const response = await authFetch('/api/auth/sign-out', { method: 'POST' });
  return { ok: response.ok };
}

export async function fetchSession(): Promise<SessionEnvelope> {
  const response = await authFetch('/api/auth/session', { method: 'GET' });

  // Any failure reads as anonymous. The alternative — throwing — would make a
  // transient network blip render an error page over a sign-in form.
  if (!response.ok) return { status: 'anonymous' };

  return (await response.json()) as SessionEnvelope;
}

export type StepUpResult =
  | { readonly ok: true; readonly authenticatedAt: string }
  | { readonly ok: false; readonly error: AuthClientError };

export async function stepUp(password: string): Promise<StepUpResult> {
  const response = await authFetch('/api/auth/step-up', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });

  if (!response.ok) return { ok: false, error: await toClientError(response) };

  const body = (await response.json()) as { authenticatedAt: string };
  return { ok: true, authenticatedAt: body.authenticatedAt };
}
