/**
 * `@naitikos/db/demo` — the in-process demo database and its synthetic data.
 *
 * A separate entry point on purpose: production imports `@naitikos/db`, and
 * nothing on that path reaches PGlite or its ~10 MB of WebAssembly. Only the
 * demo branch of `apps/web/lib/auth/session.ts` imports this module, lazily.
 */

import { systemClock } from '@naitikos/core';

import type { Database } from '../client';
import { createConsoleLogger } from '../repositories/observability.repository';
import { createDemoDatabase } from './database';
import { seedDemoData, type HistorySeeder } from './seed';
import {
  SNAPSHOT_VERSION,
  daysSince,
  isUsableSnapshot,
  migrationsFingerprint,
  type DemoSnapshot,
} from './snapshot';

export { createDemoDatabase } from './database';
export type { DemoDatabase, DemoDatabaseOptions } from './database';
export { DEMO_PERSON, seedDemoData } from './seed';
export type { HistorySeeder } from './seed';
export { daysSince, isUsableSnapshot } from './snapshot';
export type { DemoSnapshot, DemoSnapshotManifest } from './snapshot';

export type BootDemoOptions = {
  /**
   * Reads a prebuilt database (see {@link buildDemoSnapshot}). When it returns
   * null, or the snapshot is for other migrations, or anything about loading
   * it fails, the boot seeds from scratch instead: slower, never broken.
   */
  readonly snapshot?: () => Promise<DemoSnapshot | null>;
};

let booted: Promise<Database> | undefined;

const log = createConsoleLogger().child({ component: 'demo.boot' });

/**
 * The instance's demo database, migrated and seeded. Built once per process;
 * every later caller awaits the same promise.
 */
export function bootDemoDatabase(
  seedHistory?: HistorySeeder,
  now: Date = systemClock.now(),
  options: BootDemoOptions = {},
): Promise<Database> {
  booted ??= (async () => {
    const started = performance.now();
    const loaded = await fromSnapshot(options.snapshot, now);
    if (loaded !== null) {
      log.info('demo database loaded from snapshot', {
        measurements: { durationMs: Math.round(performance.now() - started), ...loaded.measurements },
      });
      return loaded.db;
    }
    const db = await seeded(seedHistory, now);
    log.info('demo database seeded', {
      measurements: { durationMs: Math.round(performance.now() - started) },
    });
    return db;
  })();
  // A failed boot is not cached, so the next request can try again.
  booted.catch(() => {
    booted = undefined;
  });
  return booted;
}

async function seeded(seedHistory: HistorySeeder | undefined, now: Date): Promise<Database> {
  const { db, migrated } = createDemoDatabase();
  await migrated;
  await seedDemoData(db, now, seedHistory);
  return db;
}

async function fromSnapshot(
  read: BootDemoOptions['snapshot'],
  now: Date,
): Promise<{ db: Database; measurements: Record<string, number> } | null> {
  if (read === undefined) return null;
  try {
    const mark = performance.now();
    const elapsed = (since: number): number => Math.round(performance.now() - since);
    const snapshot = await read();
    const readMs = elapsed(mark);
    if (snapshot === null) {
      log.warn('no demo snapshot; seeding instead', { code: 'demo_snapshot_missing' });
      return null;
    }
    if (!isUsableSnapshot(snapshot.manifest)) {
      log.warn('demo snapshot is for other migrations; seeding instead', { code: 'demo_snapshot_stale' });
      return null;
    }
    const opening = performance.now();
    const demo = createDemoDatabase({ loadDataDir: snapshot.data });
    await demo.migrated;
    const openMs = elapsed(opening);
    const shifting = performance.now();
    const shiftedDays = daysSince(snapshot.manifest.seededAt, now);
    await demo.shiftDates(shiftedDays);
    return { db: demo.db, measurements: { readMs, openMs, shiftMs: elapsed(shifting), shiftedDays } };
  } catch (error) {
    log.warn('demo snapshot could not be loaded; seeding instead', {
      code: 'demo_snapshot_failed',
      identifiers: { error: error instanceof Error ? error.name : 'unknown' },
    });
    return null;
  }
}

/**
 * Seed a fresh demo database against `now` and dump it. Run at build time, so
 * a cold start can load the result instead of writing it.
 */
export async function buildDemoSnapshot(
  seedHistory: HistorySeeder,
  now: Date = systemClock.now(),
): Promise<DemoSnapshot> {
  const demo = createDemoDatabase();
  await demo.migrated;
  await seedDemoData(demo.db, now, seedHistory);
  return {
    data: await demo.dump(),
    manifest: { version: SNAPSHOT_VERSION, migrations: migrationsFingerprint(), seededAt: now.toISOString() },
  };
}
