import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { invitationRequestSchema } from '@naitikos/api';
import { isoFromMillis, normaliseEmail, systemClock } from '@naitikos/core';
import {
  assertRoutedToSchema,
  createAuthInvitation,
  createDatabase,
  expireAuthInvitations,
  findPendingAuthInvitation,
  findIdentityStoreByEmail,
  provisionTenantSchema,
  refreshAuthInvitationToken,
  revokeAuthInvitation,
  seedReferenceData,
  SINGLETON_PROFILE_ID,
  tenantSchemaName,
} from '@naitikos/db';
import { profile } from '@naitikos/db/schema';

import { getControlDb, isPrimaryAccount } from '@/lib/auth/session';
import { guard, isGuardFailure, parseJson, traceIdFor, unhandledErrorResponse } from '@/lib/platform/context';
import { clientEnv, serverEnv } from '@/lib/env';
import { createSupabaseAdmin } from '@/lib/supabase/admin';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const traceId = traceIdFor(request);
  const guarded = await guard(request, 'security:manage');
  if (isGuardFailure(guarded)) return guarded.response;
  if (!(await isPrimaryAccount())) {
    return NextResponse.json(
      {
        error: {
          code: 'forbidden',
          message: 'Only the account that owns this Ekayu can send invitations.',
          traceId,
        },
      },
      { status: 403 },
    );
  }

  try {
    const parsed = await parseJson(request, invitationRequestSchema, guarded.context.traceId);
    if ('response' in parsed) return parsed.response;

    const email = normaliseEmail(parsed.data.email);
    const controlDb = getControlDb();
    const now = systemClock.nowMillis();
    const nowIso = isoFromMillis(now);
    const existingStore = await findIdentityStoreByEmail(controlDb, email);
    if (existingStore === 'public') {
      return NextResponse.json(
        {
          error: {
            code: 'account_exists',
            message: 'That is the owner account. It signs in with its own password.',
            traceId,
          },
        },
        { status: 409 },
      );
    }
    await expireAuthInvitations(controlDb, email, nowIso);
    const pending = await findPendingAuthInvitation(controlDb, email, nowIso);
    const service = createSupabaseAdmin();
    const logFailure = (reason: string): void =>
      guarded.context.platform.observability.logger.warn('invitation link generation failed', {
        traceId,
        component: 'auth.invitations.post',
        identifiers: { name: reason },
      });
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = isoFromMillis(now + 7 * 24 * 60 * 60 * 1000);

    if (existingStore !== null) {
      // Someone already invited, who has no password yet or has forgotten it:
      // a setup link signs them in to their own store and asks for a new one.
      // Nothing is provisioned; there is no invitation to redeem.
      const link = await generateLink(service, 'magiclink', email, parsed.data.displayName, logFailure);
      if (link === null) return deliveryFailed(traceId);
      return created(email, parsed.data.displayName, null, setupUrl(null, link));
    }

    if (pending !== null) {
      // A fresh link for someone already invited: their store exists, so only
      // the secret changes. The Auth user exists too, so the provider issues a
      // sign-in link rather than a second invitation.
      const link = await generateLink(service, 'magiclink', email, parsed.data.displayName, logFailure);
      if (link === null) return deliveryFailed(traceId);
      await refreshAuthInvitationToken(controlDb, { id: pending.id, tokenHash, expiresAt, now: nowIso });
      return created(email, pending.displayName, expiresAt, setupUrl(token, link));
    }

    const profileId = randomUUID();
    const storageSchema = tenantSchemaName(profileId);

    await provisionTenantSchema(controlDb, storageSchema);

    const tenantDb = createDatabase(serverEnv().DATABASE_URL, { searchPath: storageSchema });
    try {
      // Fail closed before writing anything if the connection ignores the
      // tenant search path: the profile row would otherwise land in public.
      await assertRoutedToSchema(tenantDb, storageSchema);
      await tenantDb.insert(profile).values({
        id: SINGLETON_PROFILE_ID,
        singleton: true,
        storageSchema,
        displayName: parsed.data.displayName,
      });
      // Without the metric registry the new store refuses every write.
      await seedReferenceData(tenantDb);
    } finally {
      await tenantDb.$client.end({ timeout: 5 });
    }

    await createAuthInvitation(controlDb, {
      profileId,
      storageSchema,
      email,
      displayName: parsed.data.displayName,
      tokenHash,
      createdBySubjectId: guarded.context.actor.subjectId,
      expiresAt,
    });

    // An Auth user can already exist for this address, for example after an
    // earlier attempt whose invitation was revoked. Then only a sign-in link
    // can be issued; redemption still requires this invitation's token.
    const link =
      (await generateLink(service, 'invite', email, parsed.data.displayName, logFailure)) ??
      (await generateLink(service, 'magiclink', email, parsed.data.displayName, logFailure));
    if (link === null) {
      await revokeAuthInvitation(controlDb, profileId, isoFromMillis(systemClock.nowMillis()));
      return deliveryFailed(traceId);
    }

    return created(email, parsed.data.displayName, expiresAt, setupUrl(token, link));
  } catch (error) {
    return unhandledErrorResponse('auth.invitations.post', traceId, error);
  }
}

type LinkType = 'invite' | 'magiclink';

/**
 * Ask the provider for a single-use link without sending its email.
 *
 * The provider's built-in mailer only delivers to the project team unless a
 * custom SMTP server is configured, and its links put the session in a URL
 * fragment the server never sees. The owner sends this link themselves; the
 * callback verifies its hash server-side.
 */
async function generateLink(
  service: ReturnType<typeof createSupabaseAdmin>,
  type: LinkType,
  email: string,
  displayName: string,
  onFailure: (reason: string) => void,
): Promise<{ readonly hashedToken: string; readonly type: LinkType } | null> {
  const result =
    type === 'invite'
      ? await service.auth.admin.generateLink({ type, email, options: { data: { display_name: displayName } } })
      : await service.auth.admin.generateLink({ type, email });
  const hashedToken = result.data.properties?.hashed_token;
  if (result.error !== null || hashedToken === undefined || hashedToken === '') {
    onFailure(result.error?.name ?? 'no_token_returned');
    return null;
  }
  return { hashedToken, type };
}

function setupUrl(token: string | null, link: { readonly hashedToken: string; readonly type: LinkType }): string {
  const url = new URL('/auth/callback', clientEnv.NEXT_PUBLIC_SITE_URL);
  if (token !== null) url.searchParams.set('inviteToken', token);
  url.searchParams.set('token_hash', link.hashedToken);
  url.searchParams.set('type', link.type);
  return url.toString();
}

function created(email: string, displayName: string, expiresAt: string | null, url: string): NextResponse {
  return NextResponse.json(
    { data: { email, displayName, expiresAt, inviteUrl: url } },
    // The link is a credential: never let anything between here and the owner keep a copy.
    { status: 201, headers: { 'cache-control': 'no-store' } },
  );
}

function deliveryFailed(traceId: string): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: 'invitation_delivery_failed',
        message: 'The invitation link could not be created. Try again in a moment.',
        traceId,
      },
    },
    { status: 502 },
  );
}
