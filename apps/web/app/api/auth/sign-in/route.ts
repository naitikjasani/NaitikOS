/**
 * POST /api/auth/sign-in
 *
 * §5.2: "route handlers are transport, not logic." This one parses, rate
 * limits, checks CSRF, delegates to the provider and to `resolveActor`, and
 * serialises. Every decision it appears to make is made elsewhere.
 */

import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { isErr } from '@naitikos/shared';
import { resolveActor, systemClock } from '@naitikos/core';
import { createAuthAuditRecorder, createIdentityRepository } from '@naitikos/db';
import { signInRequestSchema, visiblePermissions } from '@naitikos/api';

import { createServerSupabase } from '../../../../lib/supabase/clients';
import { createWritableCookieAccessor } from '../../../../lib/supabase/next-cookies';
import {
  createSupabaseAuthProvider,
  PROVIDER_RATE_LIMITED_CODE,
  PROVIDER_RATE_LIMIT_FALLBACK_SECONDS,
} from '../../../../lib/auth/supabase-auth-provider';
import { getAllowlist, getControlDb } from '../../../../lib/auth/session';
import { DEFAULT_AUTHENTICATED_PATH } from '../../../../lib/auth/routes';
import {
  csrfGuard,
  errorResponse,
  providerRateLimitedResponse,
  rateLimitGuard,
  resetRateLimit,
  traceIdFor,
} from '../../../../lib/auth/handler-context';
// `unhandledErrorResponse` lives beside the platform guard chain rather than in
// `handler-context` because that is where the shared route plumbing is kept; it
// needs nothing from the platform context itself. See its own doc comment for
// what it does and does not put in the log.
import { unhandledErrorResponse } from '../../../../lib/platform/context';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = traceIdFor(request);

  try {
    const csrf = csrfGuard(request, traceId);
    if (csrf !== null) return csrf;

    // Before parsing the body: an attacker should not be able to spend server
    // CPU on validation by flooding malformed requests.
    const limited = await rateLimitGuard(request, 'signIn', traceId);
    if (limited !== null) return limited;

    const parsed = signInRequestSchema.safeParse(await request.json());
    if (!parsed.success) {
      // A generic message. Field-level detail here would confirm which half of
      // the credentials was malformed.
      return NextResponse.json(
        {
          error: {
            code: 'validation_failed',
            message: 'Enter a valid email address and password.',
            traceId,
          },
        },
        { status: 400 },
      );
    }

    const cookieStore = await cookies();
    const supabase = createServerSupabase(createWritableCookieAccessor(cookieStore));

    const provider = createSupabaseAuthProvider(supabase);
    const identity = await provider.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    const db = getControlDb();
    const audit = createAuthAuditRecorder(db);
    const now = systemClock.now();

    if (isErr(identity)) {
      await audit.record({
        kind: 'sign_in_failed',
        email: parsed.data.email,
        strategy: 'password',
        occurredAt: now,
        traceId,
      });

      /*
       * A provider-side throttle is a 429, not whatever `toHttpError` would
       * make of the domain error carrying it. Translated here rather than in
       * the adapter because status codes are transport's business (§5.2), and
       * because `DomainError` has no rate-limited variant by design — see
       * `PROVIDER_RATE_LIMITED_CODE`.
       */
      if (identity.error.code === PROVIDER_RATE_LIMITED_CODE) {
        return providerRateLimitedResponse(traceId, PROVIDER_RATE_LIMIT_FALLBACK_SECONDS);
      }

      return errorResponse(identity.error, traceId);
    }

    // The allowlist, the role, and the audit — all of it in one call, which is
    // the only path that produces an Actor (§5.4).
    const state = await resolveActor(identity.value, {
      allowlist: getAllowlist(),
      identities: createIdentityRepository(db),
      audit,
      now,
      traceId,
    });

    if (isErr(state)) {
      // Allowlisted-out. The Supabase session was established a moment ago, so
      // it must be torn down — otherwise a rejected account holds a valid
      // cookie that middleware would wave through.
      await provider.signOut();

      /*
       * An unverified address, said out loud — and only here.
       *
       * `resolveActor` collapses "unverified" into "not permitted" on purpose,
       * and that collapse is right everywhere it runs: distinguishing the two
       * tells an unauthenticated caller that the address they guessed exists.
       *
       * This branch is the one place the argument does not apply. Reaching it
       * required `signInWithPassword` to have *succeeded* a few lines above, so
       * the caller has already proved they hold this account's password.
       * Telling them their inbox has a confirmation link in it discloses
       * nothing they could not learn by reading that inbox, and withholding it
       * leaves the operator staring at "This account is not permitted" with no
       * idea that a single click fixes it.
       *
       * Still a 403, still signed out, still no account created or elevated.
       * The refusal is unchanged; only the sentence is.
       */
      if (!identity.value.emailVerified) {
        return errorResponse(
          {
            kind: 'forbidden',
            code: 'forbidden_email_unverified',
            message:
              'Your email address has not been confirmed yet. Open the confirmation link we sent you, then sign in again.',
            reason: 'not_allowlisted',
            stepUpRequired: false,
          },
          traceId,
        );
      }

      return errorResponse(state.error, traceId);
    }

    if (state.value.status !== 'authenticated') {
      await provider.signOut();
      return errorResponse(
        { kind: 'forbidden', code: 'forbidden_not_allowlisted', message: 'This account is not permitted.', reason: 'not_allowlisted', stepUpRequired: false },
        traceId,
      );
    }

    const { actor } = state.value;

    await audit.record({
      kind: 'sign_in_succeeded',
      email: actor.email,
      subjectId: actor.subjectId,
      strategy: actor.strategy,
      occurredAt: now,
      traceId,
    });

    // Clears the failed-attempt budget so a user who mistyped twice is not
    // penalised on their next sign-out/sign-in cycle.
    await resetRateLimit(request, 'signIn');

    return NextResponse.json({
      session: {
        status: 'authenticated' as const,
        email: actor.email,
        role: actor.role,
        strategy: actor.strategy,
        authenticatedAt: actor.authenticatedAt.toISOString(),
        permissions: visiblePermissions(state.value),
      },
      redirectTo: parsed.data.redirectTo ?? DEFAULT_AUTHENTICATED_PATH,
    });
  } catch (error: unknown) {
    /*
     * The response still leaks nothing — an exception message on this path
     * could contain a credential, and §5.12 keeps it out of the body. What
     * changed is that the trace id the body points at now exists in the log.
     * The message and stack stay out of the log too, for the same reason; the
     * helper's doc comment argues that case in full.
     */
    return unhandledErrorResponse('auth.sign-in.post', traceId, error);
  }
}
