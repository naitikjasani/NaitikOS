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
  provisionTenantSchema,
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
    await expireAuthInvitations(controlDb, email, nowIso);
    const pending = await findPendingAuthInvitation(controlDb, email, nowIso);
    if (pending !== null) {
      return NextResponse.json(
        {
          error: {
            code: 'invitation_exists',
            message: 'This address already has a pending invitation.',
            traceId,
          },
        },
        { status: 409 },
      );
    }

    const service = createSupabaseAdmin();
    const profileId = randomUUID();
    const storageSchema = tenantSchemaName(profileId);
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = isoFromMillis(now + 7 * 24 * 60 * 60 * 1000);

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

    const redirectTo = new URL('/auth/callback', clientEnv.NEXT_PUBLIC_SITE_URL);
    redirectTo.searchParams.set('inviteToken', token);

    const invited = await service.auth.admin.inviteUserByEmail(email, {
      redirectTo: redirectTo.toString(),
      data: { display_name: parsed.data.displayName },
    });

    if (invited.error !== null) {
      await revokeAuthInvitation(controlDb, profileId, isoFromMillis(systemClock.nowMillis()));
      return NextResponse.json(
        {
          error: {
            code: 'invitation_delivery_failed',
            message: 'The invitation could not be sent.',
            traceId,
          },
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      { data: { email, displayName: parsed.data.displayName, expiresAt } },
      { status: 201 },
    );
  } catch (error) {
    return unhandledErrorResponse('auth.invitations.post', traceId, error);
  }
}
