/**
 * Synthetic data for the demo deployment.
 *
 * Everything here is fictional: one invented person, with a few months of
 * plausible history, written through the same repositories the app uses so the
 * domain's invariants hold. Nothing is copied from a real record.
 *
 * Dates are relative to `now`, so the demo always looks current: "today" has
 * entries, the trends end this week, and the insight windows are populated.
 */

import { createAllowlist, resolveActor } from '@naitikos/core';
import { isErr } from '@naitikos/shared';

import type { Database } from '../client';
import { createAuthAuditRecorder } from '../repositories/audit.repository';
import { createIdentityRepository } from '../repositories/identity.repository';
import { createProfileRepository } from '../repositories/profile.repository';
import { seedReferenceData } from '../seed/reference';

/** The fictional person the demo belongs to. */
export const DEMO_PERSON = {
  subjectId: '0f8fad5b-d9cb-469f-a165-70867728950e',
  email: 'demo@ekayu.app',
  displayName: 'Aarav',
  timezone: 'Asia/Kolkata',
} as const;

/** Writes the person's history: supplied by the app, which owns the write services. */
export type HistorySeeder = (db: Database, now: Date) => Promise<void>;

export async function seedDemoData(db: Database, now: Date, seedHistory?: HistorySeeder): Promise<void> {
  await seedReferenceData(db, () => undefined);

  // Sign the demo person in once through the real resolver, which creates the
  // identity and routes it to the `public` store exactly as a first sign-in does.
  const resolved = await resolveActor(
    {
      subjectId: DEMO_PERSON.subjectId,
      email: DEMO_PERSON.email,
      emailVerified: true,
      authenticatedAt: now,
      strategy: 'password',
    },
    {
      allowlist: createAllowlist([DEMO_PERSON.email]),
      identities: createIdentityRepository(db),
      audit: createAuthAuditRecorder(db),
      now,
    },
  );
  if (isErr(resolved)) throw new Error(`Demo identity could not be created: ${resolved.error.message}`);

  const profiled = await createProfileRepository(db).updateIdentity({
    displayName: DEMO_PERSON.displayName,
    timezone: DEMO_PERSON.timezone,
  });
  if (isErr(profiled)) throw new Error(`Demo profile could not be named: ${profiled.error.message}`);

  if (seedHistory !== undefined) await seedHistory(db, now);
}
