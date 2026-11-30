/**
 * GET /auth/callback
 *
 * The OAuth and magic-link return path. Exchanges a one-time code for a
 * session, then applies the same allowlist and role resolution as password
 * sign-in — §5.4's allowlist is "checked server-side on every request", and a
 * second entrance that skipped it would make the first one decorative.
 *
 * A GET that changes state, which is normally a CSRF hazard. It is safe here
 * for a specific reason: the code is single-use, unguessable, and bound to a
 * PKCE verifier held in an httpOnly cookie this browser set when it started the
 * flow. An attacker who can make a victim's browser issue this GET does not
 * hold the verifier, so the exchange fails.
 */

import { cookies } from 'next/headers';
import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { isErr } from '@naitikos/shared';
import { normaliseEmail, resolveActor, systemClock } from '@naitikos/core';
import { createAuthAuditRecorder, createIdentityRepository, redeemAuthInvitation } from '@naitikos/db';

import { createServerSupabase } from '../../../../lib/supabase/clients';
import { createWritableCookieAccessor } from '../../../../lib/supabase/next-cookies';
import { createSupabaseAuthProvider } from '../../../../lib/auth/supabase-auth-provider';
import { getAllowlist, getControlDb } from '../../../../lib/auth/session';
import { AUTH_ERROR_PATH, DEFAULT_AUTHENTICATED_PATH } from '../../../../lib/auth/routes';

/** Reasons surfaced to `/auth/error`. Coarse on purpose — see below. */
type CallbackFailure = 'invalid_code' | 'not_permitted' | 'provider_error';

function failureRedirect(request: NextRequest, reason: CallbackFailure): NextResponse {
  const url = new URL(AUTH_ERROR_PATH, request.url);
  url.searchParams.set('reason', reason);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  // An invitation link carries a token hash from `auth.admin.generateLink`
  // instead of a PKCE code: no browser started that flow, so there is no
  // verifier to bind a code to. The hash is single-use and short-lived.
  const tokenHash = params.get('token_hash');
  const linkType = params.get('type');
  const emailLink: { readonly tokenHash: string; readonly type: 'invite' | 'magiclink' } | null =
    tokenHash !== null && tokenHash !== '' && (linkType === 'invite' || linkType === 'magiclink')
      ? { tokenHash, type: linkType }
      : null;

  // The provider reports its own failures here — a cancelled consent screen,
  // a misconfigured client. Nothing to exchange.
  if (params.has('error') || ((code === null || code === '') && emailLink === null)) {
    return failureRedirect(request, 'invalid_code');
  }

  // Opening a link must not spend it: link previews and mail scanners fetch
  // URLs too. A person confirms on the next page; see `confirm/page.tsx`.
  if ((code === null || code === '') && emailLink !== null && params.get('confirm') !== '1') {
    const confirmUrl = new URL('/auth/callback/confirm', request.url);
    for (const key of ['token_hash', 'type', 'inviteToken']) {
      const value = params.get(key);
      if (value !== null) confirmUrl.searchParams.set(key, value);
    }
    return NextResponse.redirect(confirmUrl);
  }

  const cookieStore = await cookies();
  const supabase = createServerSupabase(createWritableCookieAccessor(cookieStore));

  const provider = createSupabaseAuthProvider(supabase);

  const exchanged =
    code !== null && code !== ''
      ? await provider.exchangeCodeForSession?.(code)
      : emailLink !== null && (params.get('inviteToken') !== null || emailLink.type === 'magiclink')
        ? // A setup link for an existing invitee carries no invitation token. Only
          // the server can mint a token hash, and resolveActor below still
          // refuses anyone who is neither allowlisted nor bound to a private store.
          await provider.verifyEmailLink?.(emailLink.tokenHash, emailLink.type)
        : undefined;
  if (exchanged === undefined || isErr(exchanged)) {
    return failureRedirect(request, 'invalid_code');
  }

  const db = getControlDb();
  const audit = createAuthAuditRecorder(db);
  const now = systemClock.now();

  const inviteToken = request.nextUrl.searchParams.get('inviteToken');
  if (inviteToken !== null) {
    const redeemed = await redeemAuthInvitation(db, {
      tokenHash: createHash('sha256').update(inviteToken).digest('hex'),
      email: normaliseEmail(exchanged.value.email),
      subjectId: exchanged.value.subjectId,
      now: now.toISOString(),
    });

    if (!redeemed) {
      await provider.signOut();
      return failureRedirect(request, 'not_permitted');
    }
  }

  const state = await resolveActor(exchanged.value, {
    allowlist: getAllowlist(),
    identities: createIdentityRepository(db),
    audit,
    now,
  });

  if (isErr(state) || state.value.status !== 'authenticated') {
    // A session was just established for an account that is not permitted.
    // Tear it down before redirecting, or middleware will happily let the
    // holder of that cookie through on the next request.
    await provider.signOut();
    return failureRedirect(request, 'not_permitted');
  }

  await audit.record({
    kind: 'sign_in_succeeded',
    email: state.value.actor.email,
    subjectId: state.value.actor.subjectId,
    strategy: state.value.actor.strategy,
    occurredAt: now,
  });

  if (inviteToken !== null || emailLink !== null) {
    return NextResponse.redirect(new URL('/auth/set-password', request.url));
  }

  /**
   * The post-sign-in destination.
   *
   * `next` arrives in a URL the user may have been sent, so it is untrusted.
   * Only a same-origin relative path is honoured — the same open-redirect rules
   * as `redirectPathSchema`, applied here because this path never passes
   * through that schema.
   */
  const next = request.nextUrl.searchParams.get('next');
  const safeNext =
    next !== null && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
      ? next
      : DEFAULT_AUTHENTICATED_PATH;

  return NextResponse.redirect(new URL(safeNext, request.url));
}
