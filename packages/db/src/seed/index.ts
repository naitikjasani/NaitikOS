/**
 * Seed runner — `pnpm db:seed`.
 *
 * Two categories of data, with very different rules.
 *
 * **Reference data** — the metric registry, feature flags. This is not test
 * fixture material; it is data the application requires in order to function,
 * because §9.2 rejects unregistered metric keys on write. It is seeded in every
 * environment including production, and it is idempotent.
 *
 * **Synthetic data** — §5.15 permits it in `local` and `preview` only, and
 * "never production". Not implemented yet; when it is, it goes behind the
 * {@link isLocalDatabase} guard below rather than behind a NODE_ENV check,
 * because an environment variable is a weaker guarantee than a hostname.
 */

import { ne } from 'drizzle-orm';

import { createDatabase } from '../client';
import { databaseUrl, isLocalDatabase } from '../env';
import { profile } from '../schema/identity';
import { seedReferenceData } from './reference';

async function main(): Promise<void> {
  const url = databaseUrl();
  const db = createDatabase(url);

  console.log(`Seeding ${url.includes('localhost') ? 'local' : 'remote'} database.`);
  await seedReferenceData(db, console.log);

  /*
   * ADR-0021: every invited account has its own store, and each one needs the
   * same reference data. A metric added to the registry later must reach them
   * too, or their writes for it are refused.
   */
  const tenants = await db
    .select({ storageSchema: profile.storageSchema })
    .from(profile)
    .where(ne(profile.storageSchema, 'public'));
  for (const { storageSchema } of tenants) {
    if (!/^tenant_[a-f0-9]{32}$/.test(storageSchema)) {
      throw new Error(`Refusing to seed invalid tenant schema name: ${storageSchema}`);
    }
    const tenantDb = createDatabase(url, { searchPath: storageSchema, maxConnections: 1 });
    try {
      await seedReferenceData(tenantDb);
      console.log(`  private store       ${storageSchema} seeded`);
    } finally {
      await tenantDb.$client.end({ timeout: 5 });
    }
  }

  if (isLocalDatabase(url)) {
    console.log('  synthetic data      not implemented yet (§5.15 local/preview only)');
  }

  console.log('Seed complete.');
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  });
