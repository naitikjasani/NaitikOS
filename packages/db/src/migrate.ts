/**
 * Migration runner — `pnpm db:migrate`.
 *
 * §5.15 requires this to be a discrete, gated step: "Migrations run as a
 * discrete, gated step before deployment — never automatically on boot. An
 * application that migrates its own database on startup will eventually migrate
 * it during a rollback."
 *
 * That sentence is the entire reason this is a standalone script with its own
 * connection and its own exit code, rather than something the app calls.
 */

import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { ne } from 'drizzle-orm';

import { createDatabase } from './client';
import { databaseUrl } from './env';
import { profile } from './schema/identity';
import { assertStoreIsSelfContained } from './tenant/provision';

/**
 * A copy of the migrations with every explicit `public` reference pointed at
 * one private store. Drizzle writes foreign keys as `"public"."table"`; applied
 * unchanged, a store's rows would reference the owner's tables (ADR-0021).
 */
function migrationsFor(storageSchema: string, migrationsFolder: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'naitikos-store-migrations-'));
  cpSync(migrationsFolder, folder, { recursive: true });
  for (const name of readdirSync(folder)) {
    if (!name.endsWith('.sql')) continue;
    const path = join(folder, name);
    const local = readFileSync(path, 'utf8')
      .replaceAll('"public".', `"${storageSchema}".`)
      .replaceAll(/\bpublic\./g, `"${storageSchema}".`);
    writeFileSync(path, local);
  }
  return folder;
}

async function main(): Promise<void> {
  const url = databaseUrl();

  const { hostname, port, pathname } = new URL(url);
  console.log(`Migrating ${pathname.replace('/', '')} at ${hostname}:${port}`);

  const migrationsFolder = new URL('../migrations', import.meta.url).pathname;
  const controlDb = createDatabase(url, { maxConnections: 1 });
  try {
    await migrate(controlDb, { migrationsFolder });

    const tenants = await controlDb
      .select({ storageSchema: profile.storageSchema })
      .from(profile)
      .where(ne(profile.storageSchema, 'public'));

    for (const { storageSchema } of tenants) {
      if (!/^tenant_[a-f0-9]{32}$/.test(storageSchema)) {
        throw new Error(`Refusing to migrate invalid tenant schema name: ${storageSchema}`);
      }

      const tenantDb = createDatabase(url, { searchPath: storageSchema, maxConnections: 1 });
      const localMigrations = migrationsFor(storageSchema, migrationsFolder);
      try {
        await migrate(tenantDb, { migrationsFolder: localMigrations, migrationsSchema: storageSchema });
        // Halt the deploy rather than ship a store that points at the owner's tables.
        await controlDb.$client.begin((tx) => assertStoreIsSelfContained(tx, storageSchema));
        console.log(`Migrated private schema ${storageSchema}.`);
      } finally {
        rmSync(localMigrations, { recursive: true, force: true });
        await tenantDb.$client.end({ timeout: 5 });
      }
    }
  } finally {
    await controlDb.$client.end({ timeout: 5 });
  }

  console.log('Migrations applied.');
}

main().catch((error: unknown) => {
  console.error('Migration failed:', error);
  // Non-zero so a deployment pipeline halts here rather than shipping an
  // application against a schema it does not match (§5.15).
  process.exit(1);
});
