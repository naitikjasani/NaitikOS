/**
 * The demo database: Postgres running in-process, built from the real
 * migrations and filled with synthetic data on a cold start.
 *
 * ## Why this exists
 *
 * Ekayu is invite-only and holds a real medical record, so nobody outside it
 * can see what it does. The demo deployment answers that without touching the
 * real record at all: it has no connection string, no Supabase project and no
 * credentials. Every serverless instance builds its own throwaway Postgres
 * (PGlite, Postgres compiled to WebAssembly), applies the same SQL migrations
 * production runs, and seeds a fictional person. A visitor's edits live and die
 * with that instance.
 *
 * Same dialect, same migrations, same repositories — §5.3's "one dialect"
 * argument is the reason this is PGlite and not SQLite or hand-written mocks.
 *
 * ## The one driver difference that matters
 *
 * `drizzle-orm/postgres-js` returns the rows array from `db.execute()`;
 * `drizzle-orm/pglite` returns `{ rows, fields, affectedRows }`. Repositories
 * read the former (`rows[0]`, `rows.length`), so {@link withArrayExecute}
 * presents the postgres-js shape, including inside transactions.
 */

import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { vector } from '@electric-sql/pglite-pgvector';
import { drizzle } from 'drizzle-orm/pglite';

import type { Database } from '../client';
import * as schema from '../schema';
import { DEMO_MIGRATIONS } from './migrations.generated';
import { shiftDemoDates } from './snapshot';

/** The extensions production gets from its container image / Supabase. */
const EXTENSIONS_SQL = [
  'create extension if not exists vector;',
  'create extension if not exists btree_gist;',
  'create extension if not exists pg_trgm;',
].join('\n');

type Executable = { execute: (query: unknown) => Promise<{ rows: unknown[]; affectedRows?: number }> };

/**
 * Wrap a Drizzle PGlite database (or transaction) so `execute` resolves to the
 * rows array, as `drizzle-orm/postgres-js` does.
 */
function withArrayExecute<T extends object>(target: T): T {
  return new Proxy(target, {
    get(obj, property, receiver) {
      if (property === 'execute') {
        return async (query: unknown) => {
          const result = await (obj as unknown as Executable).execute(query);
          return Object.assign(result.rows, { count: result.affectedRows ?? result.rows.length });
        };
      }
      if (property === 'transaction') {
        const transaction = Reflect.get(obj, property, receiver) as (
          run: (tx: object) => Promise<unknown>,
          config?: unknown,
        ) => Promise<unknown>;
        return (run: (tx: object) => Promise<unknown>, config?: unknown) =>
          transaction.call(obj, (tx: object) => run(withArrayExecute(tx)), config);
      }
      const value: unknown = Reflect.get(obj, property, receiver);
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(obj) : value;
    },
  });
}

export type DemoDatabase = {
  /** Typed as the production database: the repositories accept it unchanged. */
  readonly db: Database;
  /**
   * Applies the extensions and every migration. Resolves once, then is cached.
   * When loaded from a dump, the dump already holds them: it only waits for
   * the database to open.
   */
  readonly migrated: Promise<void>;
  /** The whole data directory as a gzipped tarball: what a snapshot stores. */
  readonly dump: () => Promise<Blob>;
  /** Moves every date forward by whole days (see ./snapshot.ts). */
  readonly shiftDates: (days: number) => Promise<void>;
};

export type DemoDatabaseOptions = {
  /** A data directory from {@link DemoDatabase.dump}, instead of migrating an empty one. */
  readonly loadDataDir?: Blob;
};

/**
 * postgres.js returns `int8` as a string; PGlite returns a `BigInt`, which
 * `JSON.stringify` refuses ("Do not know how to serialize a BigInt") the moment
 * a route handler returns a row with a bigint column. Matching postgres.js keeps
 * every handler unchanged.
 *
 * Setting this on the client is not enough: `drizzle-orm/pglite` passes its own
 * `parsers` (for the date types) on every query, and PGlite uses those *instead
 * of* the client's. {@link withInt8AsString} merges ours into each call.
 */
const INT8_OID = 20;
const PARSERS = { [INT8_OID]: (value: string): string => value };

type QueryOptions = { parsers?: Record<number, (value: string, typeId: number) => unknown> } & Record<string, unknown>;
type Querier = { query: (sql: string, params?: unknown[], options?: QueryOptions) => Promise<unknown> };

function withInt8AsString<T extends object>(querier: T): T {
  return new Proxy(querier, {
    get(obj, property, receiver) {
      if (property === 'query') {
        return (sql: string, params?: unknown[], options?: QueryOptions) =>
          (obj as unknown as Querier).query(sql, params, {
            ...options,
            parsers: { ...PARSERS, ...options?.parsers },
          });
      }
      if (property === 'transaction') {
        const transaction = Reflect.get(obj, property, receiver) as (run: (tx: object) => Promise<unknown>) => Promise<unknown>;
        return (run: (tx: object) => Promise<unknown>) => transaction.call(obj, (tx: object) => run(withInt8AsString(tx)));
      }
      const value: unknown = Reflect.get(obj, property, receiver);
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(obj) : value;
    },
  });
}

/** Create an in-memory Postgres: empty and migrating, or loaded from a dump. */
export function createDemoDatabase(options: DemoDatabaseOptions = {}): DemoDatabase {
  const { loadDataDir } = options;
  const client = new PGlite({
    extensions: { vector, btree_gist, pg_trgm },
    parsers: PARSERS,
    ...(loadDataDir === undefined ? {} : { loadDataDir }),
  });
  const raw = drizzle(withInt8AsString(client), { schema, casing: 'snake_case' });
  const db = withArrayExecute(raw) as unknown as Database;
  const dump = (): Promise<Blob> => client.dumpDataDir('gzip');
  const shiftDates = (days: number): Promise<void> => shiftDemoDates(client, days);

  if (loadDataDir !== undefined) return { db, migrated: client.waitReady, dump, shiftDates };

  const migrated = (async () => {
    await client.exec(EXTENSIONS_SQL);
    for (const migration of DEMO_MIGRATIONS) {
      // drizzle-kit's breakpoint marker is a comment to Postgres; exec runs the
      // whole file as one multi-statement script.
      await client.exec(migration.sql);
    }
  })();

  return { db, migrated, dump, shiftDates };
}
