/**
 * Seed the demo database once, at build time, and save it for cold starts.
 *
 * Runs before `next build` (package.json). On the demo deployment
 * (`EKAYU_DEMO=on`) it writes `demo-snapshot/`; everywhere else it removes any
 * left-over folder, so the production build never ships the demo's data.
 *
 * Run with `--conditions=react-server`: the seed writes through the app's
 * server modules, which import `server-only`, and that condition is what lets
 * them load outside Next.
 */

import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { isDemoMode } from '../lib/demo/mode';
import { SNAPSHOT_DATA, SNAPSHOT_DIRECTORY, SNAPSHOT_MANIFEST } from '../lib/demo/snapshot';

const directory = path.join(import.meta.dirname, '..', SNAPSHOT_DIRECTORY);

await rm(directory, { recursive: true, force: true });

if (isDemoMode()) {
  // Imported here, so a production build never loads PGlite or the story.
  const [{ buildDemoSnapshot }, { seedDemoHistory }] = await Promise.all([
    import('@naitikos/db/demo'),
    import('../lib/demo/history'),
  ]);
  const started = performance.now();
  const snapshot = await buildDemoSnapshot(seedDemoHistory);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, SNAPSHOT_DATA), Buffer.from(await snapshot.data.arrayBuffer()));
  await writeFile(path.join(directory, SNAPSHOT_MANIFEST), `${JSON.stringify(snapshot.manifest, null, 2)}\n`);
  const megabytes = (snapshot.data.size / 1_048_576).toFixed(1);
  console.log(
    `Demo snapshot: ${megabytes} MB, seeded in ${String(Math.round(performance.now() - started))} ms.`,
  );
} else {
  console.log('Demo snapshot: not the demo deployment, skipped.');
}

// PGlite keeps the event loop alive; the work is done.
process.exit(0);
