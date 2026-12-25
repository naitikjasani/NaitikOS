import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { renderMigrationsModule } from '../../scripts/bundle-demo-migrations';

describe('the demo migrations bundle', () => {
  it('matches migrations/*.sql — run `pnpm --filter @naitikos/db demo:bundle` if this fails', () => {
    const generated = readFileSync(fileURLToPath(new URL('./migrations.generated.ts', import.meta.url)), 'utf8');
    expect(generated).toBe(renderMigrationsModule());
  });
});
