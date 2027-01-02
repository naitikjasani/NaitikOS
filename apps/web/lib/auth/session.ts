/**
 * Server-side session resolution.
 *
 * The milestone asked for no duplicated auth logic. This module is where that
 * is kept honest: **every** server-side answer to "who is this?" comes from
 * {@link getAuthState}, and every answer to "may they?" comes from
 * {@link requireServerPermission}. Layouts, route handlers, and server actions
 * all call these; none of them assembles an allowlist check or a Supabase
 * client of its own.
 */

import { cookies } from 'next/headers';
import { cache } from 'react';
import type { Result } from '@naitikos/shared';
import { isErr, isOk } from '@naitikos/shared';
import type { Actor, Allowlist, AuthState, DomainError, Permission } from '@naitikos/core';
import { ANONYMOUS, createAllowlist, resolveActor, systemClock } from '@naitikos/core';
import {
  assertRoutedToSchema,
  createAuthAuditRecorder,
  createDatabase,
  createIdentityRepository,
  createProfileRepository,
  findProfileStorageSchema,
} from '@naitikos/db';
import type { Database } from '@naitikos/db';
import { requirePermission, requireSession } from '@naitikos/api';

import { serverEnv } from '../env';
import { isDemoMode } from '../demo/mode';
import { createReadOnlyCookieAccessor, createServerSupabase } from '../supabase/clients';
import { createSupabaseAuthProvider } from './supabase-auth-provider';

/* -------------------------------------------------------------------------
 * Process-scoped singletons
 *
 * The allowlist and the database pool are built once. The allowlist in
 * particular throws when empty (§5.4), so building it at first use turns a
 * misconfiguration into an immediate, loud failure.
 * ---------------------------------------------------------------------- */

let cachedAllowlist: Allowlist | undefined;
let cachedDb: Database | undefined;
const tenantDbs = new Map<string, Promise<Database>>();

function allowlist(): Allowlist {
  cachedAllowlist ??= createAllowlist(serverEnv().AUTH_ALLOWLIST);
  return cachedAllowlist;
}

function database(): Database {
  // In demo mode `cachedDb` is the in-process database, set by `demoDatabase()`
  // before any caller can reach this line (every path enters via getAuthState).
  cachedDb ??= createDatabase(serverEnv().DATABASE_URL);
  return cachedDb;
}

/* -------------------------------------------------------------------------
 * Demo mode (see lib/demo/mode.ts)
 *
 * The same app on a throwaway, in-process Postgres seeded with a fictional
 * person, signed in through the real `resolveActor` so roles and permissions
 * behave exactly as for the owner. Imported lazily: production never loads
 * PGlite or the synthetic history.
 * ---------------------------------------------------------------------- */

async function demoDatabase(): Promise<Database> {
  const [{ bootDemoDatabase }, { seedDemoHistory }, { readDemoSnapshot }] = await Promise.all([
    import('@naitikos/db/demo'),
    import('../demo/history'),
    import('../demo/snapshot'),
  ]);
  // Pages and route handlers are bundled separately, so a module-level cache
  // gives each its own database and what one writes the other never sees. The
  // process is the thing they share.
  const shared = globalThis as { ekayuDemoDatabase?: Promise<Database> };
  // The build's snapshot when there is one (a fraction of a second), else the
  // full seed (seconds): see packages/db/src/demo/snapshot.ts.
  shared.ekayuDemoDatabase ??= bootDemoDatabase(seedDemoHistory, systemClock.now(), {
    snapshot: readDemoSnapshot,
  });
  const db = await shared.ekayuDemoDatabase;
  cachedDb = db;
  return db;
}

async function demoAuthState(): Promise<AuthState> {
  const db = await demoDatabase();
  const { DEMO_PERSON } = await import('@naitikos/db/demo');
  const resolved = await resolveActor(
    {
      subjectId: DEMO_PERSON.subjectId,
      email: DEMO_PERSON.email,
      emailVerified: true,
      authenticatedAt: systemClock.now(),
      strategy: 'password',
    },
    {
      allowlist: createAllowlist([DEMO_PERSON.email]),
      identities: createIdentityRepository(db),
      audit: createAuthAuditRecorder(db),
      now: systemClock.now(),
    },
  );
  return isOk(resolved) ? resolved.value : ANONYMOUS;
}

/**
 * Resolve the current request's auth state.
 *
 * Wrapped in React's `cache`, which deduplicates within a single request. That
 * matters more than it looks: a protected layout, a server component, and a
 * route handler in the same render would otherwise each call
 * `supabase.auth.getUser()` — a verified network round trip apiece (see the
 * adapter's note on `getUser` vs `getSession`). One request, one verification.
 *
 * Returns `ANONYMOUS` rather than throwing when the caller is not signed in;
 * refusal is the guards' job, not this function's.
 */
export const getAuthState = cache(async (): Promise<AuthState> => {
  if (isDemoMode()) return demoAuthState();

  const cookieStore = await cookies();

  // Read-only: a Server Component cannot write cookies, and middleware has
  // already refreshed the session before this render began.
  const supabase = createServerSupabase(
    createReadOnlyCookieAccessor(() => cookieStore.getAll().map((c) => ({ name: c.name, value: c.value }))),
  );

  const provider = createSupabaseAuthProvider(supabase);
  const identity = await provider.getIdentity();

  // A provider failure is treated as anonymous rather than surfaced. A
  // transient Supabase outage should send the user to sign-in, not render a
  // stack trace over a medical record.
  if (isErr(identity)) return ANONYMOUS;

  const db = database();
  const resolved = await resolveActor(identity.value, {
    allowlist: allowlist(),
    identities: createIdentityRepository(db),
    audit: createAuthAuditRecorder(db),
    now: systemClock.now(),
  });

  // A refusal — not allowlisted, revoked, unverified — is also anonymous from
  // the perspective of rendering. It has already been audited by `resolveActor`.
  return isOk(resolved) ? resolved.value : ANONYMOUS;
});

/** The actor, or `null`. For rendering decisions only — never authorization. */
export async function getActor(): Promise<Actor | null> {
  const state = await getAuthState();
  return state.status === 'authenticated' ? state.actor : null;
}

/**
 * Require an authenticated caller.
 *
 * Returns a `Result` rather than redirecting, because the right response
 * differs by caller: a page redirects, a route handler returns 401. Deciding
 * that here would force one of them to be wrong.
 */
export async function requireServerSession(): Promise<Result<Actor, DomainError>> {
  const state = await getAuthState();
  return requireSession({
    state,
    audit: createAuthAuditRecorder(database()),
    now: systemClock.now(),
  });
}

/**
 * Require a permission, auditing the refusal.
 *
 * Delegates to `@naitikos/api`, which delegates to `core`'s `authorize`. Three
 * layers, one decision — the layering exists so the decision is testable
 * without any of the other two (§5.4).
 */
export async function requireServerPermission(
  permission: Permission,
  traceId?: string,
): Promise<Result<Actor, DomainError>> {
  const state = await getAuthState();
  return requirePermission(
    {
      state,
      audit: createAuthAuditRecorder(database()),
      now: systemClock.now(),
      ...(traceId === undefined ? {} : { traceId }),
    },
    permission,
  );
}

/** Control-plane database for identity, invitations, and security audit records. */
export function getControlDb(): Database {
  return database();
}

/**
 * Resolve the authenticated account's private data store.
 *
 * Tenant pools use a schema-only search path, so an absent tenant relation
 * errors instead of reading the owner's identically named public table.
 */
export async function getDb(): Promise<Database> {
  const actor = await getActor();
  if (actor === null) throw new Error('A private data store requires an authenticated account.');

  const storageSchema = await findProfileStorageSchema(database(), actor.subjectId);
  if (storageSchema === null) throw new Error('No active private data store is registered for this account.');
  if (storageSchema === 'public') return database();

  let db = tenantDbs.get(storageSchema);
  if (db === undefined) {
    db = openTenantDb(storageSchema);
    tenantDbs.set(storageSchema, db);
    // A failed proof is not cached, so the next request tries again.
    void db.catch(() => tenantDbs.delete(storageSchema));
  }
  return db;
}

/**
 * Whether the signed-in account is the original owner, whose record lives in
 * the `public` store. Invited accounts hold the `owner` role inside their own
 * store, but ADR-0021 keeps issuing invitations with the original owner only.
 */
export async function isPrimaryAccount(): Promise<boolean> {
  const actor = await getActor();
  if (actor === null) return false;
  return (await findProfileStorageSchema(database(), actor.subjectId)) === 'public';
}

/** A pool is handed out only after it proves it reaches the private store. */
async function openTenantDb(storageSchema: string): Promise<Database> {
  const candidate = createDatabase(serverEnv().DATABASE_URL, { searchPath: storageSchema });
  try {
    await assertRoutedToSchema(candidate, storageSchema);
    return candidate;
  } catch (error) {
    await candidate.$client.end({ timeout: 5 });
    throw error;
  }
}

/**
 * The signed-in person's display name and time zone, from their own store.
 *
 * Used to address them by name across the shell. Deduplicated per request, and
 * never throws: a page must not fail because a greeting could not be read, so
 * any failure returns null and the interface falls back to unnamed copy.
 */
/**
 * A display name worth addressing someone by, or `null`.
 *
 * An account created from an invitation starts with its email as the display
 * name. "Good evening, someone@example.com" reads as a bug, so an email-shaped
 * name counts as no name and the interface asks for one instead.
 */
function usableName(displayName: string): string | null {
  const name = displayName.trim();
  return name === '' || name.includes('@') ? null : name;
}

export const getProfileGreeting = cache(
  async (): Promise<{ readonly name: string | null; readonly timezone: string } | null> => {
    try {
      const identity = await createProfileRepository(await getDb()).getIdentity();
      if (!isOk(identity)) return null;
      return { name: usableName(identity.value.displayName), timezone: identity.value.timezone };
    } catch {
      return null;
    }
  },
);

/** The shared allowlist, for the sign-in handler. */
export function getAllowlist(): Allowlist {
  return allowlist();
}
