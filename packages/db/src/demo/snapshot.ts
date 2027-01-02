/**
 * A prebuilt demo database, so a cold start loads data instead of writing it.
 *
 * ## Why
 *
 * Seeding the demo runs every migration and then writes a few months of history
 * through the real services: thousands of statements. On a laptop that is
 * about 2.5 seconds; on a serverless instance it was about 15, and every new
 * instance paid it before answering its first request. Loading a dump of the
 * same database takes a fraction of a second.
 *
 * ## The catch, and how it is handled
 *
 * The story is written relative to "now", and a dump freezes one "now": the
 * moment it was built. {@link shiftDemoDates} moves every date in the database
 * forward by whole days, so the story ends today again. It is generic on
 * purpose: it reads the live catalogue rather than a list of columns, so a new
 * table or column is shifted without anyone remembering to add it.
 *
 * Whole days keep every time of day and every IST day key consistent with each
 * other. What drifts is the calendar: a salary seeded on the 1st lands on a
 * later day of the month, and weekday patterns slide. The data is fictional;
 * a story that ends today matters more than which weekday the gym falls on.
 */

import { DEMO_MIGRATIONS } from './migrations.generated';

/** What a snapshot records about itself, next to the dump. */
export type DemoSnapshotManifest = {
  /** Bumped when the snapshot's format or meaning changes. */
  readonly version: number;
  /** {@link migrationsFingerprint} of the migrations the dump was built from. */
  readonly migrations: string;
  /** The "now" the story was written against, as an ISO instant. */
  readonly seededAt: string;
};

export type DemoSnapshot = {
  readonly data: Blob;
  readonly manifest: DemoSnapshotManifest;
};

export const SNAPSHOT_VERSION = 1;

const DAY_MS = 86_400_000;

/**
 * FNV-1a over every bundled migration. A dump built from other migrations
 * would be a different schema, so it is refused rather than loaded.
 */
export function migrationsFingerprint(): string {
  let hash = 0x811c9dc5;
  for (const migration of DEMO_MIGRATIONS) {
    const text = `${migration.name}\n${migration.sql}\n`;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return `${String(DEMO_MIGRATIONS.length)}-${hash.toString(16).padStart(8, '0')}`;
}

/** Whether a manifest describes a dump this code can load. */
export function isUsableSnapshot(manifest: DemoSnapshotManifest): boolean {
  return (
    manifest.version === SNAPSHOT_VERSION &&
    manifest.migrations === migrationsFingerprint() &&
    Number.isFinite(Date.parse(manifest.seededAt))
  );
}

/**
 * Whole days between the seeding clock and `now`, rounded down, so the shifted story
 * never ends after `now`: nothing in it can be in the future.
 */
export function daysSince(seededAt: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(seededAt)) / DAY_MS));
}

type Column = {
  readonly table_schema: string;
  readonly table_name: string;
  readonly column_name: string;
  readonly data_type: string;
  readonly is_generated: string;
  readonly identity_generation: string | null;
};

/** The two PGlite methods the shift needs. */
export type SnapshotQuerier = {
  query<T>(sql: string): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<unknown>;
};

/*
 * What counts as a date. The story is recent, so only years from 2000 are
 * shifted: anything earlier is a sentinel (the reference foods are "valid
 * since" the epoch, meaning always), not part of it.
 */

/** `YYYY-MM-DD`: the app's day keys, and the plain dates inside JSON. */
const DAY_KEY = String.raw`^2\d{3}-\d{2}-\d{2}$`;
/** An ISO instant, as `isoFromMillis` writes it (or with an offset). */
const INSTANT = String.raw`^2\d{3}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$`;
const INSTANT_FORMAT = `'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;
/** `--MM-DD`: a birthday, which the story places relative to today ("in twelve days"). */
const MONTH_DAY = String.raw`^--\d{2}-\d{2}$`;
/** `DD-Mon-YYYY` inside prose: how the sample lab reports print their dates. */
const PROSE_DATE = String.raw`\d{2}-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-2\d{3}`;
const FIRST_STORY_INSTANT = `timestamptz '2000-01-01T00:00:00Z'`;

const quote = (name: string): string => `"${name.replaceAll('"', '""')}"`;

/** SQL for a text value: shifted if it is, or holds, one of the date forms above. */
function shiftText(value: string, days: string): string {
  return (
    `CASE WHEN ${value} ~ '${DAY_KEY}' THEN (${value}::date + ${days})::text ` +
    `WHEN ${value} ~ '${INSTANT}' THEN to_char((${value}::timestamptz + make_interval(days => ${days})) AT TIME ZONE 'UTC', ${INSTANT_FORMAT}) ` +
    // 2000 is a leap year, so --02-29 parses.
    `WHEN ${value} ~ '${MONTH_DAY}' THEN to_char(('2000' || substr(${value}, 2))::date + ${days}, '"--"MM-DD') ` +
    `WHEN ${value} ~ '${PROSE_DATE}' THEN pg_temp.demo_shift_prose(${value}, ${days}) ` +
    `ELSE ${value} END`
  );
}

function shiftExpression(column: Column, days: number): string {
  const name = quote(column.column_name);
  switch (column.data_type) {
    case 'timestamp with time zone':
      return `CASE WHEN ${name} >= ${FIRST_STORY_INSTANT} THEN ${name} + make_interval(days => ${String(days)}) ELSE ${name} END`;
    case 'timestamp without time zone':
      return `CASE WHEN ${name} >= timestamp '2000-01-01' THEN ${name} + make_interval(days => ${String(days)}) ELSE ${name} END`;
    case 'date':
      return `CASE WHEN ${name} >= date '2000-01-01' THEN ${name} + ${String(days)} ELSE ${name} END`;
    case 'text':
    case 'character varying':
      return shiftText(name, String(days));
    case 'jsonb':
      return `pg_temp.demo_shift_json(${name}, ${String(days)})`;
    default:
      return name;
  }
}

/**
 * Tables left on the real calendar. A review covers a calendar week or month,
 * and its text names it ("Monthly review — November 2026"); shifted, the
 * period would straddle two months under a heading that names one. Left as
 * built, it stays a true review of a past period, only an older one.
 */
const CALENDAR_TABLES: ReadonlySet<string> = new Set(['public.review']);

const SHIFTED_TYPES = new Set([
  'timestamp with time zone',
  'timestamp without time zone',
  'date',
  'text',
  'character varying',
  'jsonb',
]);

/** Shifts each `DD-Mon-YYYY` inside a longer text, leaving the rest as written. */
const SHIFT_PROSE_FUNCTION = `
CREATE FUNCTION pg_temp.demo_shift_prose(value text, days integer) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $prose$
DECLARE
  done text := '';
  rest text := value;
  found text;
  at integer;
BEGIN
  LOOP
    found := substring(rest FROM '${PROSE_DATE.replace('(Jan', '(?:Jan')}');
    EXIT WHEN found IS NULL;
    at := strpos(rest, found);
    done := done || substr(rest, 1, at - 1) || to_char(to_date(found, 'DD-Mon-YYYY') + days, 'DD-Mon-YYYY');
    rest := substr(rest, at + length(found));
  END LOOP;
  RETURN done || rest;
END
$prose$;`;

/** Walks a JSON value and shifts every string that is a date or an instant. */
const SHIFT_JSON_FUNCTION = `
CREATE FUNCTION pg_temp.demo_shift_json(value jsonb, days integer) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $shift$
DECLARE
  text_value text;
BEGIN
  CASE jsonb_typeof(value)
    WHEN 'object' THEN
      RETURN (SELECT coalesce(jsonb_object_agg(key, pg_temp.demo_shift_json(item, days)), '{}'::jsonb)
              FROM jsonb_each(value) AS entry(key, item));
    WHEN 'array' THEN
      RETURN (SELECT coalesce(jsonb_agg(pg_temp.demo_shift_json(item, days) ORDER BY position), '[]'::jsonb)
              FROM jsonb_array_elements(value) WITH ORDINALITY AS entry(item, position));
    WHEN 'string' THEN
      text_value := value #>> '{}';
      RETURN to_jsonb(${shiftText('text_value', 'days')});
    ELSE
      RETURN value;
  END CASE;
END
$shift$;`;

/**
 * Move every date in the database forward by `days` whole days.
 *
 * Each table is copied aside, emptied and refilled in one statement, rather
 * than updated in place: an in-place update moves rows one at a time, and
 * shifting a unique day key onto its neighbour's old value would collide
 * halfway through. `session_replication_role = replica` switches off triggers
 * for the duration: the append-only guards on observations and the event log
 * (right for real edits, not for relabelling the calendar) and the foreign-key
 * checks (every row comes back, so nothing can dangle).
 */
export async function shiftDemoDates(client: SnapshotQuerier, days: number): Promise<void> {
  if (!Number.isInteger(days) || days < 0)
    throw new Error(`Demo snapshot: cannot shift by ${String(days)} days.`);
  if (days === 0) return;

  // pg_catalog rather than information_schema: the same facts, and reading
  // them through the information_schema views took as long as the rewrite.
  const columns = (
    await client.query<Column>(`
      SELECT n.nspname AS table_schema, c.relname AS table_name, a.attname AS column_name,
             CASE base.typname
               WHEN 'timestamptz' THEN 'timestamp with time zone'
               WHEN 'timestamp' THEN 'timestamp without time zone'
               WHEN 'varchar' THEN 'character varying'
               ELSE base.typname
             END AS data_type,
             CASE WHEN a.attgenerated = 's' THEN 'ALWAYS' ELSE 'NEVER' END AS is_generated,
             CASE a.attidentity WHEN 'a' THEN 'ALWAYS' WHEN 'd' THEN 'BY DEFAULT' END AS identity_generation
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_type t ON t.oid = a.atttypid
      JOIN pg_type base ON base.oid = CASE WHEN t.typtype = 'd' THEN t.typbasetype ELSE t.oid END
      WHERE c.relkind IN ('r', 'p')
        -- A partition is rewritten through its parent, which routes each
        -- shifted row to the partition its new date belongs in. Rewriting it
        -- directly would shift its rows twice.
        AND NOT c.relispartition
        AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\\_%'
        AND a.attnum > 0 AND NOT a.attisdropped
      ORDER BY n.nspname, c.relname, a.attnum`)
  ).rows;

  const tables = new Map<string, Column[]>();
  for (const column of columns) {
    if (CALENDAR_TABLES.has(`${column.table_schema}.${column.table_name}`)) continue;
    const key = `${quote(column.table_schema)}.${quote(column.table_name)}`;
    tables.set(key, [...(tables.get(key) ?? []), column]);
  }

  // Most tables are empty in the demo; rewriting them is wasted time.
  const candidates = [...tables.keys()];
  const filled = new Set(
    candidates.length === 0
      ? []
      : (
          await client.query<{ name: string }>(
            candidates
              .map(
                (table) =>
                  `SELECT '${table.replaceAll("'", "''")}' AS name WHERE EXISTS (SELECT 1 FROM ${table})`,
              )
              .join(' UNION ALL '),
          )
        ).rows.map((row) => row.name),
  );

  const statements: string[] = [];
  for (const [table, tableColumns] of tables) {
    if (!filled.has(table)) continue;
    const writable = tableColumns.filter((column) => column.is_generated !== 'ALWAYS');
    if (!writable.some((column) => SHIFTED_TYPES.has(column.data_type))) continue;
    const overriding = writable.some((column) => column.identity_generation === 'ALWAYS')
      ? ' OVERRIDING SYSTEM VALUE'
      : '';
    statements.push(
      `CREATE TEMP TABLE demo_shift AS SELECT * FROM ${table};`,
      `DELETE FROM ${table};`,
      `INSERT INTO ${table} (${writable.map((column) => quote(column.column_name)).join(', ')})${overriding} ` +
        `SELECT ${writable.map((column) => shiftExpression(column, days)).join(', ')} FROM demo_shift;`,
      'DROP TABLE demo_shift;',
    );
  }

  await client.exec(
    [
      'BEGIN;',
      "SET LOCAL session_replication_role = 'replica';",
      "SET LOCAL TimeZone = 'UTC';",
      SHIFT_PROSE_FUNCTION,
      SHIFT_JSON_FUNCTION,
      ...statements,
      'DROP FUNCTION pg_temp.demo_shift_json(jsonb, integer);',
      'DROP FUNCTION pg_temp.demo_shift_prose(text, integer);',
      'COMMIT;',
    ].join('\n'),
  );
}
