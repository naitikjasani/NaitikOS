import { and, eq, gt, isNull, lt } from 'drizzle-orm';

import type { Database } from '../client';
import { authIdentity, authInvitation, profile } from '../schema/identity';

export type NewAuthInvitation = {
  readonly profileId: string;
  readonly storageSchema: string;
  readonly email: string;
  readonly displayName: string;
  readonly tokenHash: string;
  readonly createdBySubjectId: string;
  readonly expiresAt: string;
};

/** Write the control-plane profile and its single-use invite atomically. */
export async function createAuthInvitation(db: Database, input: NewAuthInvitation): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(profile).values({
      id: input.profileId,
      singleton: true,
      storageSchema: input.storageSchema,
      displayName: input.displayName,
    });

    await tx.insert(authInvitation).values({
      id: crypto.randomUUID(),
      email: input.email,
      displayName: input.displayName,
      tokenHash: input.tokenHash,
      profileId: input.profileId,
      createdBySubjectId: input.createdBySubjectId,
      expiresAt: input.expiresAt,
    });
  });
}

/**
 * Redeem a matching invite exactly once and bind the verified provider subject
 * to its pre-provisioned private store.
 */
export async function redeemAuthInvitation(
  db: Database,
  input: { readonly tokenHash: string; readonly email: string; readonly subjectId: string; readonly now: string },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select({ id: authInvitation.id, profileId: authInvitation.profileId })
      .from(authInvitation)
      .where(
        and(
          eq(authInvitation.tokenHash, input.tokenHash),
          eq(authInvitation.email, input.email),
          isNull(authInvitation.acceptedAt),
          isNull(authInvitation.revokedAt),
          isNull(authInvitation.deletedAt),
          gt(authInvitation.expiresAt, input.now),
        ),
      )
      .for('update')
      .limit(1);

    if (invite === undefined) return false;

    await tx.insert(authIdentity).values({
      id: crypto.randomUUID(),
      subjectId: input.subjectId,
      email: input.email,
      profileId: invite.profileId,
      role: 'owner',
    });

    await tx
      .update(authInvitation)
      .set({ acceptedAt: input.now, updatedAt: input.now })
      .where(eq(authInvitation.id, invite.id));

    return true;
  });
}

export async function findPendingAuthInvitation(
  db: Database,
  email: string,
  now: string,
): Promise<{ readonly id: string; readonly displayName: string; readonly expiresAt: string } | null> {
  const [row] = await db
    .select({ id: authInvitation.id, displayName: authInvitation.displayName, expiresAt: authInvitation.expiresAt })
    .from(authInvitation)
    .where(
      and(
        eq(authInvitation.email, email),
        isNull(authInvitation.acceptedAt),
        isNull(authInvitation.revokedAt),
        isNull(authInvitation.deletedAt),
        gt(authInvitation.expiresAt, now),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function revokeAuthInvitation(db: Database, profileId: string, revokedAt: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(authInvitation)
      .set({ revokedAt, updatedAt: revokedAt })
      .where(and(eq(authInvitation.profileId, profileId), isNull(authInvitation.acceptedAt)));
    await tx
      .update(profile)
      .set({ deletedAt: revokedAt, deleteReason: 'invite_delivery_failed', updatedAt: revokedAt })
      .where(and(eq(profile.id, profileId), isNull(profile.deletedAt)));
  });
}

export async function expireAuthInvitations(db: Database, email: string, now: string): Promise<void> {
  await db
    .update(authInvitation)
    .set({ revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(authInvitation.email, email),
        isNull(authInvitation.acceptedAt),
        isNull(authInvitation.revokedAt),
        lt(authInvitation.expiresAt, now),
      ),
    );
}

/**
 * Replace a pending invitation's secret and expiry, for a fresh link.
 *
 * The old link stops working at once because only the new hash is stored.
 * The invitee's store is untouched: it was provisioned with the first link.
 */
export async function refreshAuthInvitationToken(
  db: Database,
  input: { readonly id: string; readonly tokenHash: string; readonly expiresAt: string; readonly now: string },
): Promise<void> {
  await db
    .update(authInvitation)
    .set({ tokenHash: input.tokenHash, expiresAt: input.expiresAt, updatedAt: input.now })
    .where(
      and(
        eq(authInvitation.id, input.id),
        isNull(authInvitation.acceptedAt),
        isNull(authInvitation.revokedAt),
        isNull(authInvitation.deletedAt),
      ),
    );
}

/**
 * The store an address's active account lives in: `public` for the original
 * owner, a tenant schema for an invitee, or null when the address has no
 * account.
 */
export async function findIdentityStoreByEmail(db: Database, email: string): Promise<string | null> {
  const [row] = await db
    .select({ storageSchema: profile.storageSchema })
    .from(authIdentity)
    .innerJoin(profile, eq(authIdentity.profileId, profile.id))
    .where(
      and(
        eq(authIdentity.email, email),
        isNull(authIdentity.disabledAt),
        isNull(authIdentity.deletedAt),
        isNull(profile.deletedAt),
      ),
    )
    .limit(1);
  return row?.storageSchema ?? null;
}
