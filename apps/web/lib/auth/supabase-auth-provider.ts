/**
 * The Supabase adapter for `core`'s {@link AuthProvider} port.
 *
 * This is the "auth swap" boundary §5.4 describes. Everything above it — the
 * allowlist, the role matrix, the step-up window, every guard — is written
 * against the interface and does not know Supabase exists. Replacing the
 * provider means rewriting this file and nothing else.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthError, User } from '@supabase/supabase-js';
import type { Result } from '@naitikos/shared';
import { err, ok } from '@naitikos/shared';
import type { AuthProvider, DomainError, PasswordCredentials, ProviderIdentity } from '@naitikos/core';
import { preconditionFailedError, unauthenticatedError, validationError } from '@naitikos/core';

/**
 * The code a provider-side throttle carries out of this adapter.
 *
 * It exists because `DomainError` is a closed union (§5.12) with no
 * rate-limited variant, and adding one is an ADR-sized decision rather than a
 * convenience — 429 is a transport concern that `packages/api` already models
 * with `rateLimitedResponse`, deliberately outside the domain so a unit test
 * cannot rate-limit the domain.
 *
 * So the adapter reports "the provider refused on a precondition" and names the
 * precondition, and the sign-in handler recognises this code and serialises it
 * as the 429 it actually is. The alternative — which is what this file did
 * before — was to call it `forbidden_insufficient_permission`, a 403 that
 * carries no `Retry-After`, tells the operator they lack a permission they
 * were never missing, and silently disables the client's "try again in N
 * minutes" branch.
 */
export const PROVIDER_RATE_LIMITED_CODE = 'provider_rate_limited';

/**
 * How long to tell a throttled caller to wait, when the provider will not say.
 *
 * Supabase returns a 429 with no `Retry-After`, so this is a guess and is
 * written down as one. Sixty seconds is the conservative direction: too long
 * wastes a minute, too short invites the client to spend the operator's next
 * attempt on another rejection.
 */
export const PROVIDER_RATE_LIMIT_FALLBACK_SECONDS = 60;

/**
 * Map a Supabase user to a provider identity.
 *
 * `authenticatedAt` comes from `last_sign_in_at`, not from the token's `iat`.
 * The distinction is load-bearing for step-up (§5.4): a session refreshed
 * silently for thirty days has a *recent* token and a *stale* authentication,
 * and using `iat` would let a month-old session export a medical record without
 * re-prompting.
 */
function toIdentity(user: User, strategy: ProviderIdentity['strategy']): ProviderIdentity | null {
  const email = user.email;
  if (email === undefined || email === '') return null;

  const lastSignIn = user.last_sign_in_at;

  return {
    subjectId: user.id,
    email,
    // Supabase sets `email_confirmed_at` when the address is verified. Absent
    // means unverified, which `resolveActor` refuses.
    emailVerified: user.email_confirmed_at != null,
    /**
     * Parsing a timestamp the provider supplied, not reading the wall clock.
     * §11.3's ban targets the latter — an ambient `new Date()` silently adopts
     * the runtime's zone. This adopts Supabase's, which is UTC and explicit.
     *
     * The epoch fallback is deliberately the *oldest possible* instant: a user
     * with no recorded sign-in is treated as maximally stale, so step-up
     * (§5.4) demands re-authentication rather than waving them through.
     */
    // eslint-disable-next-line no-restricted-syntax -- Parsing a provider-supplied ISO timestamp, not reading wall time. See above.
    authenticatedAt: lastSignIn == null ? new Date(0) : new Date(lastSignIn),
    strategy,
  };
}

/**
 * Translate a provider error.
 *
 * **Every credential failure returns the same error.** Supabase distinguishes
 * "user not found" from "invalid password"; surfacing that distinction would
 * make the sign-in form an account-enumeration oracle, and with a single valid
 * address the one thing worth not confirming is which address it is.
 *
 * Rate limiting is passed through as a precondition failure carrying
 * {@link PROVIDER_RATE_LIMITED_CODE}, because a client that is being throttled
 * by the provider needs to know that rather than retry.
 */
function toDomainError(error: AuthError): DomainError {
  if (error.status === 429) {
    return preconditionFailedError(
      'provider_rate_limit',
      'The sign-in provider is throttling requests.',
      PROVIDER_RATE_LIMITED_CODE,
    );
  }

  if (error.status === 400 || error.status === 401) {
    return unauthenticatedError('invalid_token', 'Those credentials are not valid.');
  }

  /*
   * Anything else is a genuine provider fault, and the provider's own sentence
   * does not go in it.
   *
   * `message` is declared developer-facing (`domain-error.ts`) — and this one
   * travels: the handler serialises it into the error body and the sign-in form
   * renders it verbatim, so "Database error querying schema" or "AuthApiError:
   * Invalid API key" appeared under the password box. That is an internals leak
   * (§5.14's reconnaissance argument) and, more immediately, it is unreadable:
   * it names no cause the operator recognises and no action they can take.
   *
   * The fixed sentence below says the two true things — it is not you, and
   * waiting is the move. `error.status` would be the useful diagnostic and it
   * belongs in the log, not here; §5.13 keeps auth-path logging out of this
   * adapter entirely, because everything in reach of this function is one call
   * away from a credential.
   */
  return validationError('auth_provider_error', 'The sign-in service is not responding. Try again in a moment.');
}

export function createSupabaseAuthProvider(client: SupabaseClient): AuthProvider {
  return {
    async signInWithPassword(
      credentials: PasswordCredentials,
    ): Promise<Result<ProviderIdentity, DomainError>> {
      const { data, error } = await client.auth.signInWithPassword({
        email: credentials.email,
        password: credentials.password,
      });

      if (error !== null) return err(toDomainError(error));

      const identity = data.user === null ? null : toIdentity(data.user, 'password');
      if (identity === null) {
        return err(unauthenticatedError('invalid_token', 'Those credentials are not valid.'));
      }

      return ok(identity);
    },

    async getIdentity(): Promise<Result<ProviderIdentity | null, DomainError>> {
      /**
       * `getUser`, never `getSession`.
       *
       * `getSession` reads the cookie and trusts it. `getUser` verifies the JWT
       * against the auth server. On a server that is the difference between
       * checking a credential and believing one — a forged cookie passes
       * `getSession` and fails `getUser`.
       *
       * It costs a network round trip per protected request, which is the price
       * of the guarantee and is why middleware does it once rather than every
       * component doing it.
       */
      const { data, error } = await client.auth.getUser();

      if (error !== null) {
        // A missing session is not an error condition — an anonymous visitor on
        // a public page reaches here constantly.
        if (error.status === 401 || error.status === 400) return ok(null);
        return err(toDomainError(error));
      }

      if (data.user === null) return ok(null);

      const strategy = inferStrategy(data.user);
      return ok(toIdentity(data.user, strategy));
    },

    async refresh(): Promise<Result<ProviderIdentity | null, DomainError>> {
      const { data, error } = await client.auth.refreshSession();

      if (error !== null) {
        // An expired or revoked refresh token means signed out, not broken.
        if (error.status === 401 || error.status === 400) return ok(null);
        return err(toDomainError(error));
      }

      if (data.user === null) return ok(null);
      return ok(toIdentity(data.user, inferStrategy(data.user)));
    },

    async signOut(): Promise<Result<void, DomainError>> {
      /**
       * `scope: 'global'` — revoke every session, not just this browser's.
       *
       * The port's contract requires server-side revocation: "A logout that
       * only deletes a local cookie leaves a valid token in whatever else holds
       * it, which is the difference between signing out and hiding the
       * evidence." On a phone that may have been handed to someone, local-only
       * sign-out is not sign-out.
       */
      const { error } = await client.auth.signOut({ scope: 'global' });
      if (error !== null) return err(toDomainError(error));
      return ok(undefined);
    },

    async reauthenticate(
      credentials: PasswordCredentials,
    ): Promise<Result<ProviderIdentity, DomainError>> {
      /**
       * Step-up (§5.4).
       *
       * Implemented as a fresh password sign-in, which Supabase treats as
       * establishing a session for the same user — updating `last_sign_in_at`
       * and therefore the step-up clock. The existing session survives because
       * it is the same subject; the port's requirement that "the existing
       * session must survive" is met.
       *
       * A dedicated re-auth endpoint would be cleaner. Supabase's
       * `reauthenticate()` sends a one-time code by email and is built for a
       * different flow, so this is the honest option available today. Recorded
       * in docs/auth.md as debt.
       */
      const { data, error } = await client.auth.signInWithPassword({
        email: credentials.email,
        password: credentials.password,
      });

      if (error !== null) return err(toDomainError(error));

      const identity = data.user === null ? null : toIdentity(data.user, 'password');
      if (identity === null) {
        return err(unauthenticatedError('invalid_token', 'Those credentials are not valid.'));
      }

      return ok(identity);
    },

    async startOAuth(strategy, redirectTo): Promise<Result<string, DomainError>> {
      // Only Google is modelled today, and it is disabled in the registry. The
      // guard is here rather than at the call site so an enabled-but-unmapped
      // strategy cannot silently start a redirect to nowhere.
      if (strategy !== 'oauth_google') {
        return err(validationError('unsupported_strategy', `No OAuth mapping for "${strategy}".`));
      }

      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          // `consent` rather than the default: it forces the account chooser,
          // so a shared machine does not silently reuse a signed-in Google
          // account. Worth the extra click on a health record.
          queryParams: { prompt: 'consent' },
          skipBrowserRedirect: true,
        },
      });

      if (error !== null) return err(toDomainError(error));
      if (data.url === null) {
        return err(validationError('oauth_no_url', 'The provider returned no redirect URL.'));
      }

      return ok(data.url);
    },

    async exchangeCodeForSession(code: string): Promise<Result<ProviderIdentity, DomainError>> {
      const { data, error } = await client.auth.exchangeCodeForSession(code);

      if (error !== null) return err(toDomainError(error));

      const identity = data.user === null ? null : toIdentity(data.user, inferStrategy(data.user));
      if (identity === null) {
        return err(unauthenticatedError('invalid_token', 'That sign-in link is not valid.'));
      }

      return ok(identity);
    },

    async verifyEmailLink(
      tokenHash: string,
      type: 'invite' | 'magiclink',
    ): Promise<Result<ProviderIdentity, DomainError>> {
      // Server-side verification of a link from `auth.admin.generateLink`.
      // Unlike the provider's own email, nothing arrives in a URL fragment the
      // server cannot read, so the session is set in this response's cookies.
      const { data, error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });

      if (error !== null) return err(toDomainError(error));

      const identity = data.user === null ? null : toIdentity(data.user, inferStrategy(data.user));
      if (identity === null) {
        return err(unauthenticatedError('invalid_token', 'That sign-in link is not valid.'));
      }

      return ok(identity);
    },

    async sendMagicLink(email: string, redirectTo: string): Promise<Result<void, DomainError>> {
      /**
       * §5.4's specified strategy, wired but disabled in the registry.
       *
       * `shouldCreateUser: false` is the important argument: §5.4 requires
       * sign-up to be disabled at the provider, and without this a magic link
       * to an unknown address would *create* that account. The allowlist would
       * still refuse it at sign-in, but an attacker-created row in `auth.users`
       * is a worse starting position than no row.
       */
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: redirectTo, shouldCreateUser: false },
      });

      if (error !== null) return err(toDomainError(error));
      return ok(undefined);
    },
  };
}

/**
 * Infer which strategy produced the current session.
 *
 * Supabase records the identity providers on the user. `email` covers both
 * password and magic link — it cannot distinguish them, so password is assumed,
 * which is correct while it is the only enabled email strategy. Revisit when
 * magic link is turned on.
 */
function inferStrategy(user: User): ProviderIdentity['strategy'] {
  const providers = user.app_metadata['providers'];
  if (Array.isArray(providers) && providers.includes('google')) return 'oauth_google';
  return 'password';
}
