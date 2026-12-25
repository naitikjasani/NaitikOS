/**
 * `@naitikos/db/demo` — the in-process demo database and its synthetic data.
 *
 * A separate entry point on purpose: production imports `@naitikos/db`, and
 * nothing on that path reaches PGlite or its ~10 MB of WebAssembly. Only the
 * demo branch of `apps/web/lib/auth/session.ts` imports this module, lazily.
 */

import { systemClock } from '@naitikos/core';

import type { Database } from '../client';
import { createDemoDatabase } from './database';
import { seedDemoData, type HistorySeeder } from './seed';

export { createDemoDatabase } from './database';
export type { DemoDatabase } from './database';
export { DEMO_PERSON, seedDemoData } from './seed';
export type { HistorySeeder } from './seed';

let booted: Promise<Database> | undefined;

/**
 * The instance's demo database, migrated and seeded. Built once per process;
 * every later caller awaits the same promise.
 */
export function bootDemoDatabase(
  seedHistory?: HistorySeeder,
  now: Date = systemClock.now(),
): Promise<Database> {
  booted ??= (async () => {
    const { db, migrated } = createDemoDatabase();
    await migrated;
    await seedDemoData(db, now, seedHistory);
    return db;
  })();
  // A failed boot is not cached, so the next request can try again.
  booted.catch(() => {
    booted = undefined;
  });
  return booted;
}
