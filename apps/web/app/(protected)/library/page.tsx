/** `/library` — the pillar overview (§3.2). */

import type { ReactNode } from 'react';
import { ErrorState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { LibraryOverviewScreen } from '@/features/library';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadLibraryOverview } from '@/lib/platform/library';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Library · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function LibraryPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Library" permission="observation:read" />;

  const board = await loadLibraryOverview(await getDb());

  return (
    <PageContainer
      title="Library"
      description="Reference data. The vocabulary the record is written in — not a new domain, a place to read the ones that already exist."
    >
      {board.ok ? (
        <LibraryOverviewScreen board={board.value} />
      ) : (
        /* See `/work/page.tsx`. A registry that will not load is a read
           failure, and saying so is cheaper than a paragraph nobody can act on. */
        <ErrorState
          title="Could not load the Library"
          description="Nothing is lost — the registries are written by the modules that own them and are untouched by this. Reloading usually resolves it."
        />
      )}
    </PageContainer>
  );
}
