import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '@naitikos/api';

/**
 * The browser half of the double-submit check (§5.14).
 *
 * `csrfGuard` refuses every write that does not echo the CSRF cookie in a
 * header. Each client used to call `fetch` itself, and most never sent the
 * header, so their writes were refused with a 403. Writes go through
 * {@link sendWrite} so that no caller has to remember it.
 */

/** Read the token the proxy seeded. Script-readable by design: it is not a credential. */
export function readCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;

  const prefix = `${CSRF_COOKIE_NAME}=`;
  const match = document.cookie.split('; ').find((entry) => entry.startsWith(prefix));
  return match === undefined ? null : decodeURIComponent(match.slice(prefix.length));
}

/**
 * `fetch` for this app's own API, with the CSRF header attached.
 *
 * Only paths under `/api/` get the token, so it is never sent to another
 * origin. The cookie is read on every call, because it can be re-issued while
 * a page stays open.
 */
export function sendWrite(path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = readCsrfToken();
  if (token !== null && path.startsWith('/api/')) headers.set(CSRF_HEADER_NAME, token);

  return fetch(path, { ...init, headers, credentials: 'same-origin' });
}
