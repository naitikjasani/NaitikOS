/**
 * Private stores (ADR-0021) — integration, against real Postgres.
 *
 * The properties an invitation relies on:
 *
 *   - A new store starts empty: none of the owner's rows are copied.
 *   - A store handle reads and writes only its own tables, in both directions.
 *   - The copy keeps the original index names, which the repositories use to
 *     turn constraint violations into domain errors.
 *   - A store has its own sequences, and nothing in it references the owner's
 *     relations.
 *   - Extension operators the queries use still resolve inside a store.
 */

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDatabase, type Database } from '../client';
import { seedReferenceData } from '../seed/reference';
import { assertRoutedToSchema, provisionTenantSchema, tenantSchemaName } from './provision';

const DATABASE_URL = process.env['DATABASE_URL'];
// The suite runs against the owner's store; inside a store it would provision a store within a store.
const RUNS_IN_OWNER_STORE = DATABASE_URL !== undefined && !DATABASE_URL.includes('search_path=');

describe.skipIf(!RUNS_IN_OWNER_STORE)('private data stores', () => {
  const schemaName = tenantSchemaName(randomUUID());
  const ownerSentinel = `owner-sentinel-${randomUUID()}`;
  const storeSentinel = `store-sentinel-${randomUUID()}`;
  let owner: Database;
  let store: Database;

  beforeAll(async () => {
    owner = createDatabase(DATABASE_URL as string);
    await owner.$client`INSERT INTO journal_prompt (id, prompt) VALUES (gen_random_uuid(), ${ownerSentinel})`;
    await provisionTenantSchema(owner, schemaName);
    store = createDatabase(DATABASE_URL as string, { searchPath: schemaName });
    await seedReferenceData(store);
  });

  afterAll(async () => {
    await store.$client.end({ timeout: 5 });
    await owner.$client.unsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await owner.$client`DELETE FROM journal_prompt WHERE prompt IN (${ownerSentinel}, ${storeSentinel})`;
    await owner.$client.end({ timeout: 5 });
  });

  it('routes the handle to the store', async () => {
    await expect(assertRoutedToSchema(store, schemaName)).resolves.toBeUndefined();
  });

  it('refuses a handle that is not routed to the store', async () => {
    await expect(assertRoutedToSchema(owner, schemaName)).rejects.toThrow(/not routed/);
  });

  it('starts without any of the owner’s rows', async () => {
    const rows = await store.$client<{ count: number }[]>`
      SELECT count(*)::int AS count FROM journal_prompt WHERE prompt = ${ownerSentinel}`;
    expect(rows[0]?.count).toBe(0);
  });

  it('keeps writes in the store out of the owner’s record', async () => {
    await store.$client`INSERT INTO journal_prompt (id, prompt) VALUES (gen_random_uuid(), ${storeSentinel})`;

    const inOwner = await owner.$client<{ count: number }[]>`
      SELECT count(*)::int AS count FROM journal_prompt WHERE prompt = ${storeSentinel}`;
    const inStore = await store.$client<{ count: number }[]>`
      SELECT count(*)::int AS count FROM journal_prompt WHERE prompt = ${storeSentinel}`;
    expect(inOwner[0]?.count).toBe(0);
    expect(inStore[0]?.count).toBe(1);
  });

  it('seeds the reference data writes depend on', async () => {
    const [ownerCount] = await owner.$client<{ count: number }[]>`SELECT count(*)::int AS count FROM metric`;
    const [storeCount] = await store.$client<{ count: number }[]>`SELECT count(*)::int AS count FROM metric`;
    expect(storeCount?.count).toBeGreaterThan(0);
    expect(storeCount?.count).toBe(ownerCount?.count);
  });

  it('keeps the original index names', async () => {
    const rows = await owner.$client<{ name: string }[]>`
      SELECT public_index.indexname AS name
        FROM pg_indexes public_index
       WHERE public_index.schemaname = 'public'
         AND public_index.tablename IN (
           SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition)
         AND NOT EXISTS (
           SELECT 1 FROM pg_indexes store_index
            WHERE store_index.schemaname = ${schemaName}
              AND store_index.indexname = public_index.indexname)`;
    expect(rows.map((row) => row.name)).toEqual([]);
  });

  it('gives the store its own sequences', async () => {
    const rows = await owner.$client<{ count: number }[]>`
      SELECT count(*)::int AS count
        FROM pg_attrdef column_default
        JOIN pg_class owner_table ON owner_table.oid = column_default.adrelid
        JOIN pg_namespace owner_schema ON owner_schema.oid = owner_table.relnamespace
        JOIN pg_depend dependency ON dependency.classid = 'pg_attrdef'::regclass
                                 AND dependency.objid = column_default.oid
        JOIN pg_class referenced ON referenced.oid = dependency.refobjid
        JOIN pg_namespace referenced_schema ON referenced_schema.oid = referenced.relnamespace
       WHERE owner_schema.nspname = ${schemaName}
         AND referenced.relkind = 'S'
         AND referenced_schema.nspname <> ${schemaName}`;
    expect(rows[0]?.count).toBe(0);
  });

  it('resolves the fuzzy-match operator inside the store', async () => {
    const rows = await store.$client<{ close: boolean; score: number }[]>`
      SELECT 'bench press' % 'bech pres' AS close, similarity('bench press', 'bech pres') AS score`;
    expect(rows[0]?.close).toBe(true);
    expect(rows[0]?.score).toBeGreaterThan(0.3);
  });
});
