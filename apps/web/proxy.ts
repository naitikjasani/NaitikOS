/**
 * The proxy — Next 16's name for what was `middleware.ts`. The one place a
 * session is refreshed and a route is guarded.
 *
 * Four jobs, in this order, and the order is not arbitrary:
 *
 *   1. **Refresh the session.** Only middleware can. A Server Component cannot
 *      write cookies, so a token refreshed during render is discarded — see
 *      `lib/supabase/clients.ts`. Everything downstream depends on this having
 *      happened, which is why it runs first and unconditionally.
 *   2. **Guard the route.** Default deny (`lib/auth/routes.ts`).
 *   3. **Seed the CSRF token** if absent, so a form rendered on the next
 *      response has one to submit.
 *   4. **Attach security headers**, including the per-request CSP nonce
 *      (§5.14). Last, so every response above gets them.
 *
 * ## What this deliberately does *not* do
 *
 * It does not check the allowlist, and it does not resolve a role. Both need a
 * database, and the edge runtime has no Postgres driver. More importantly, a
 * middleware that authorizes would be a *second* authorization site, and §5.4
 * wants exactly one — `authorize()` in core, reached through the guards.
 *
 * So this is a coarse gate: "is there a session at all?" A caller with a valid
 * Supabase session but no allowlist entry passes here and is refused by
 * `getAuthState()` on the very next step, which renders as anonymous. That is
 * correct behaviour, not a hole — but it does mean **the proxy must never be
 * the only thing standing between a request and data.**
 */

import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import {
  CSRF_COOKIE_OPTIONS,
  buildSecurityHeaders,
  generateCsrfToken,
  generateNonce,
  type SecurityHeaderOptions,
} from '@naitikos/api';

import { csrfCookieAttributes } from './lib/auth/cookies';
import { NONCE_HEADER, requestHeadersWithNonce } from './lib/http/request-security';
import { clientEnv, isDevelopment } from './lib/env';
import { SESSION_COOKIE_OPTIONS } from './lib/supabase/clients';
import { DEMO_REFUSAL_MESSAGE, isDemoMode, isRefusedInDemo } from './lib/demo/mode';
import {
  DEFAULT_AUTHENTICATED_PATH,
  SIGN_IN_PATH,
  isApiRoute,
  isPublicRoute,
  isUnguarded,
  signInUrlFor,
} from './lib/auth/routes';

/**
 * The request headers to forward onward, carrying the nonce.
 *
 * **This has to be a *request* header.** `headers()` in a Server Component reads
 * the headers of the incoming request, not the ones on the response — so setting
 * the nonce only on the response (which is what this file used to do) meant
 * `RootLayout` read `null`, fell back to `''`, and rendered the pre-paint theme
 * script with an empty nonce. Two symptoms followed: a hydration mismatch on
 * `<script nonce>`, and — the one that matters — the script being **blocked by
 * the CSP**, since `script-src` has no `unsafe-inline`. The theme stamp silently
 * never ran.
 *
 * Rebuilt from `request.headers` at each call site rather than hoisted, because
 * `request.cookies.set()` mutates the underlying `cookie` header and the Supabase
 * refresh path needs the updated value forwarded.
 *
 * The request's `Content-Security-Policy` is forwarded too, because that is
 * where Next looks for the nonce to put on its own scripts; see
 * `lib/http/request-security.ts`.
 */
function forwardedHeaders(request: NextRequest, nonce: string): Headers {
  return requestHeadersWithNonce(request.headers, securityOptions(nonce));
}

/** The options both the forwarded request CSP and the response headers use. */
function securityOptions(nonce: string): SecurityHeaderOptions {
  return {
    nonce,
    // The only cross-origin destination this app may reach (§5.14: "Explicit
    // allowlist for the model API endpoint and nothing else").
    connectSources: [clientEnv.NEXT_PUBLIC_SUPABASE_URL],
    development: isDevelopment(),
  };
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;

  // Static assets: no session work, no headers worth the CPU.
  if (isUnguarded(pathname)) return NextResponse.next();

  const nonce = generateNonce();

  // The demo has no Supabase project to ask: everyone is the demo person.
  if (isDemoMode()) return demoProxy(request, nonce);

  /**
   * The response object must be created *before* the Supabase client, and the
   * client must be given a reference to it.
   *
   * `@supabase/ssr` writes refreshed tokens by calling `setAll`, which mutates
   * cookies on this response. Creating a fresh `NextResponse` afterwards — the
   * intuitive thing to do — silently discards the refreshed session, and the
   * symptom is a user signed out every hour with no error anywhere.
   */
  let response = NextResponse.next({
    request: { headers: forwardedHeaders(request, nonce) },
  });

  const supabase = createServerClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookieOptions: SESSION_COOKIE_OPTIONS,
      cookies: {
        getAll: () => request.cookies.getAll().map((c) => ({ name: c.name, value: c.value })),
        setAll: (cookiesToSet) => {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          // Rebuilt from the now-mutated request, so the refreshed `cookie`
          // header *and* the nonce both survive this second construction.
          response = NextResponse.next({
            request: { headers: forwardedHeaders(request, nonce) },
          });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  /* --- 1. Refresh ---------------------------------------------------- */

  /**
   * `getUser()` verifies the JWT with the auth server; `getSession()` merely
   * decodes the cookie. On a trust boundary that difference is the entire
   * point — and the call has the side effect of refreshing an expiring token,
   * which is what keeps §5.4's thirty-day sliding session sliding.
   */
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const hasSession = user !== null;

  /* --- 2. Guard ------------------------------------------------------ */

  const isPublic = isPublicRoute(pathname);

  if (pathname === '/' && hasSession) {
    // Signed in, `/` is Today. There is no landing page distinct from Today
    // for the owner (§3.2: "a separate landing page is a page whose question
    // is 'where do I go?', which P8 forbids answering with navigation").
    return withSecurity(
      NextResponse.redirect(new URL(DEFAULT_AUTHENTICATED_PATH, request.url)),
      nonce,
      response,
    );
  }
  // Signed out, `/` renders the public front page (`app/(public)/page.tsx`):
  // what Ekayu is, with "Sign in" and "Try the demo". A visitor who follows a
  // link here from a résumé or portfolio sees the product, not a bare form.
  // It names no account, so it confirms nothing about who uses it (P7).

  if (!hasSession && !isPublic) {
    if (isApiRoute(pathname)) {
      // An API route gets a status, not a redirect. A fetch that follows a 307
      // to an HTML sign-in page produces a JSON parse error three layers away
      // from the actual cause.
      return withSecurity(
        NextResponse.json(
          {
            error: {
              code: 'unauthenticated_no_session',
              message: 'Authentication required.',
              traceId: request.headers.get('x-vercel-id') ?? 'local',
            },
          },
          { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="naitikos"' } },
        ),
        nonce,
        response,
      );
    }

    return withSecurity(
      NextResponse.redirect(new URL(signInUrlFor(pathname, search), request.url)),
      nonce,
      response,
    );
  }

  if (hasSession && pathname.startsWith(SIGN_IN_PATH)) {
    // Already signed in: bounce off the sign-in page rather than rendering a
    // form that will fail confusingly.
    return withSecurity(
      NextResponse.redirect(new URL(DEFAULT_AUTHENTICATED_PATH, request.url)),
      nonce,
      response,
    );
  }

  /* --- 3. CSRF seed --------------------------------------------------- */

  if (request.cookies.get(CSRF_COOKIE_OPTIONS.name) === undefined) {
    /*
     * The attributes come from `lib/auth/cookies.ts`, which decides `Secure`
     * from the deployment's configured origin rather than from `NODE_ENV`.
     *
     * This used to be `secure: !isDevelopment()`, with a comment reasoning that
     * browsers reject `Secure` over plain http and local development would
     * break. The premise was right and the predicate was wrong: `NODE_ENV`
     * describes a *build*, and `next build && next start` over
     * `http://localhost` is a production build on a plaintext connection. The
     * browser dropped the cookie, `csrfGuard`'s double-submit check then found
     * nothing to compare, and every mutation answered 403 with nothing
     * explaining why.
     *
     * See that file for why the origin is trustworthy here and the `Host`
     * header and `x-forwarded-proto` are not.
     */
    response.cookies.set(
      CSRF_COOKIE_OPTIONS.name,
      generateCsrfToken(),
      csrfCookieAttributes(clientEnv.NEXT_PUBLIC_SITE_URL),
    );
  }

  /* --- 4. Headers ----------------------------------------------------- */

  // The nonce reached the render layer on the *request* headers, set by
  // `forwardedHeaders` above — that is what `headers()` reads in a Server
  // Component. Nothing to set here.
  return withSecurity(response, nonce, response);
}

/**
 * Attach security headers, carrying over any cookies already set.
 *
 * The `carrier` argument exists because of the refresh trap described above: a
 * redirect built with `NextResponse.redirect` is a *different* response from
 * the one Supabase wrote refreshed cookies onto. Copying them across is what
 * stops a redirect silently signing the user out.
 */
/**
 * The demo deployment's proxy (lib/demo/mode.ts): no session to refresh, no
 * sign-in to send anyone to. `/` and the auth pages go straight to Today, and
 * the routes that need a real account or service answer 403 with a reason.
 * The sign-in page itself can be looked at; its form gets that same 403.
 * Security headers and the CSRF seed are the same as production's.
 */
function demoProxy(request: NextRequest, nonce: string): NextResponse {
  const { pathname } = request.nextUrl;
  const response = NextResponse.next({ request: { headers: forwardedHeaders(request, nonce) } });

  if (isRefusedInDemo(pathname)) {
    return withSecurity(
      NextResponse.json(
        { error: { code: 'demo_read_only', message: DEMO_REFUSAL_MESSAGE, traceId: 'demo' } },
        { status: 403 },
      ),
      nonce,
    );
  }

  if (pathname === '/' || (pathname.startsWith('/auth') && pathname !== SIGN_IN_PATH)) {
    return withSecurity(NextResponse.redirect(new URL(DEFAULT_AUTHENTICATED_PATH, request.url)), nonce);
  }

  if (request.cookies.get(CSRF_COOKIE_OPTIONS.name) === undefined) {
    response.cookies.set(
      CSRF_COOKIE_OPTIONS.name,
      generateCsrfToken(),
      csrfCookieAttributes(clientEnv.NEXT_PUBLIC_SITE_URL),
    );
  }
  return withSecurity(response, nonce, response);
}

function withSecurity(
  target: NextResponse,
  nonce: string,
  carrier?: NextResponse,
): NextResponse {
  if (carrier !== undefined && carrier !== target) {
    for (const cookie of carrier.cookies.getAll()) {
      target.cookies.set(cookie);
    }
  }

  const headers = buildSecurityHeaders(securityOptions(nonce));

  for (const [name, value] of Object.entries(headers)) {
    target.headers.set(name, value);
  }

  return target;
}

export const config = {
  /**
   * Everything except static assets.
   *
   * Written as a negative lookahead rather than a list of protected prefixes,
   * because a positive list means a new route is unprotected until someone
   * remembers to add it. This way a new route is covered the moment it exists.
   */
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)',
  ],
};

export { NONCE_HEADER };
