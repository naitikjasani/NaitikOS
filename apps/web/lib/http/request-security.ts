/**
 * The request headers the proxy forwards to the render layer.
 *
 * Pure, so it can be tested without a Next runtime or a Supabase project; the
 * proxy supplies the options.
 *
 * ## Two headers, two readers
 *
 * - `x-naitikos-nonce` is read by `RootLayout` through `headers()`, for the
 *   pre-paint theme script.
 * - `Content-Security-Policy` is read by **Next itself**. Next puts the nonce
 *   on its own scripts (the framework chunks and the inline scripts that stream
 *   each page's content) only when it can find the nonce in the *request's*
 *   CSP header. Without it the response carried a nonce-only `script-src` with
 *   `'strict-dynamic'`, the framework's scripts carried no nonce, and a browser
 *   with nothing cached blocked all of them: the sign-in form never hydrated
 *   and the demo sat on "Loading page" for good.
 *
 * Both are built from the same options as the response headers, so the
 * request and the response can never disagree about the nonce.
 */

import { buildContentSecurityPolicy, type SecurityHeaderOptions } from '@naitikos/api';

/** Header carrying the CSP nonce to the render layer. */
export const NONCE_HEADER = 'x-naitikos-nonce';

export function requestHeadersWithNonce(source: Headers, options: SecurityHeaderOptions): Headers {
  const headers = new Headers(source);
  headers.set(NONCE_HEADER, options.nonce);
  headers.set('Content-Security-Policy', buildContentSecurityPolicy(options));
  return headers;
}
