/**
 * Where the demo's prebuilt database lives, and how a cold start reads it.
 *
 * `scripts/build-demo-snapshot.ts` writes it before `next build`, on the demo
 * deployment only; `next.config.ts` ships the folder with every function. A
 * missing or unreadable snapshot is not an error: the boot seeds from scratch,
 * as it did before snapshots existed (packages/db/src/demo/snapshot.ts).
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { DemoSnapshot, DemoSnapshotManifest } from '@naitikos/db/demo';

/** Relative to the app (`apps/web`). Git-ignored: it is a build output. */
export const SNAPSHOT_DIRECTORY = 'demo-snapshot';
export const SNAPSHOT_DATA = 'ekayu-demo.tar.gz';
export const SNAPSHOT_MANIFEST = 'manifest.json';

/**
 * Where to look. A function's working directory is the app on Vercel and
 * under `next start`, but the repository root when run from there.
 */
function directories(): string[] {
  const cwd = process.cwd();
  return [path.join(cwd, SNAPSHOT_DIRECTORY), path.join(cwd, 'apps', 'web', SNAPSHOT_DIRECTORY)];
}

export async function readDemoSnapshot(): Promise<DemoSnapshot | null> {
  for (const directory of directories()) {
    try {
      const [manifest, data] = await Promise.all([
        readFile(path.join(directory, SNAPSHOT_MANIFEST), 'utf8'),
        readFile(path.join(directory, SNAPSHOT_DATA)),
      ]);
      return { manifest: JSON.parse(manifest) as DemoSnapshotManifest, data: new Blob([data]) };
    } catch {
      // Not here; try the next place. None: the boot logs it and seeds.
    }
  }
  return null;
}
