/**
 * The demo's prebuilt database, moved forward a week, tells the same story a
 * fresh seed a week later would.
 *
 * The clock is faked so the two seeds differ only in "now": a real run would
 * stamp wall-clock columns and UUIDv7 ids from two different moments. Ids and
 * hybrid-logical-clock stamps (which record when a row was written, not when
 * it happened) are masked out of every value; what is left must match row for
 * row. Birthdays are compared on their own: all of them move with the story.
 */

import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  bootDemoDatabase,
  buildDemoSnapshot,
  createDemoDatabase,
  daysSince,
  isUsableSnapshot,
  seedDemoData,
  type DemoSnapshot,
} from '@naitikos/db/demo';
import type { Database } from '@naitikos/db';

vi.mock('server-only', () => ({}));

const DAY_MS = 86_400_000;
/** Mid-month, so a week earlier is the same month. */
const TODAY = new Date('2026-12-16T08:00:00.000Z');
const A_WEEK_AGO = new Date(TODAY.getTime() - 7 * DAY_MS);

/**
 * Seeded by the calendar rather than by "days ago", so a shift cannot
 * reproduce them exactly: salary on the 1st, rent on the 3rd, a balance
 * reading at the start of each month, subscriptions billed on a day of the
 * month. Reviews are left on the calendar on purpose (see CALENDAR_TABLES).
 */
const FOLLOWS_THE_CALENDAR = new Set(['account_balance', 'money_transaction', 'subscription', 'review']);

const MASKS = [
  ['[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '<id>'],
  ['"hlc": "[0-9a-f]{16}-[0-9a-f]{12}"', '"hlc": "<hlc>"'],
  ['"birthday": "--[0-9]{2}-[0-9]{2}"', '"birthday": "<birthday>"'],
] as const;

let snapshot: DemoSnapshot;
let shifted: Database;
let fresh: Database;
const warnings: unknown[][] = [];

beforeAll(async () => {
  const { seedDemoHistory } = await import('./history');
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(A_WEEK_AGO);
    snapshot = await buildDemoSnapshot(seedDemoHistory, A_WEEK_AGO);

    vi.setSystemTime(TODAY);
    const warn = vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
      warnings.push(args);
    });
    shifted = await bootDemoDatabase(seedDemoHistory, TODAY, { snapshot: () => Promise.resolve(snapshot) });
    warn.mockRestore();

    const demo = createDemoDatabase();
    await demo.migrated;
    await seedDemoData(demo.db, TODAY, seedDemoHistory);
    fresh = demo.db;
  } finally {
    vi.useRealTimers();
  }
}, 180_000);

async function tables(db: Database): Promise<string[]> {
  const rows = await db.execute<{ name: string }>(`
    select table_name as name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
      and not exists (select 1 from pg_inherits where inhrelid = format('public.%I', table_name)::regclass)
    order by 1`);
  return rows.map((row) => row.name);
}

/** Every row of a table as text, masked, sorted: comparable across two seeds. */
async function contents(db: Database, table: string): Promise<string[]> {
  const masked = MASKS.reduce(
    (expression, [pattern, replacement]) =>
      `regexp_replace(${expression}, '${pattern}', '${replacement}', 'g')`,
    'to_jsonb(t)::text',
  );
  const rows = await db.execute<{ row: string }>(`select ${masked} as row from "${table}" t`);
  return rows.map((row) => row.row).sort();
}

describe('the demo snapshot', () => {
  it('is loaded, not bypassed', () => {
    expect(warnings).toEqual([]);
  });

  it('matches a fresh seed a week later, table by table', async () => {
    const differing: string[] = [];
    for (const table of await tables(fresh)) {
      if (FOLLOWS_THE_CALENDAR.has(table)) continue;
      const [a, b] = [await contents(shifted, table), await contents(fresh, table)];
      if (JSON.stringify(a) !== JSON.stringify(b)) differing.push(table);
    }
    expect(differing).toEqual([]);
  });

  it('keeps reviews on calendar weeks and months', async () => {
    const rows = await shifted.execute<{ kind: string; day: number; weekday: number }>(`
      select kind::text as kind,
             extract(day from period_start at time zone 'Asia/Kolkata')::int as day,
             extract(isodow from period_start at time zone 'Asia/Kolkata')::int as weekday
      from review`);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      if (row.kind === 'monthly') expect(row.day).toBe(1);
      if (row.kind === 'weekly') expect(row.weekday).toBe(1);
    }
  });

  it('keeps a birthday that was coming up, coming up', async () => {
    const birthday = async (db: Database): Promise<string | undefined> =>
      (await db.execute<{ birthday: string }>(`select birthday from person where name = 'Riya'`))[0]
        ?.birthday;
    expect(await birthday(shifted)).toBe(await birthday(fresh));
  });

  it('still refuses to delete an observation once shifted', async () => {
    const failure: unknown = await shifted.execute('delete from observation').then(
      () => null,
      (error: unknown) => error,
    );
    expect((failure as { cause?: Error } | null)?.cause?.message).toMatch(/append-only/);
  });
});

describe('whether a snapshot is used', () => {
  it('refuses a snapshot built from other migrations', () => {
    expect(isUsableSnapshot(snapshot.manifest)).toBe(true);
    expect(isUsableSnapshot({ ...snapshot.manifest, migrations: '0-00000000' })).toBe(false);
    expect(isUsableSnapshot({ ...snapshot.manifest, seededAt: 'yesterday' })).toBe(false);
  });

  it('shifts by whole days, never past now and never backwards', () => {
    const seededAt = '2026-12-09T08:00:00.000Z';
    expect(daysSince(seededAt, new Date('2026-12-09T20:00:00.000Z'))).toBe(0);
    expect(daysSince(seededAt, new Date('2026-12-16T07:59:59.999Z'))).toBe(6);
    expect(daysSince(seededAt, new Date('2026-12-16T08:00:00.000Z'))).toBe(7);
    expect(daysSince(seededAt, new Date('2026-12-01T00:00:00.000Z'))).toBe(0);
  });
});
