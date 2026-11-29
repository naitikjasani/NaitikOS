/** `/library/foods` — canonical food definitions (§3.2, §4.3). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { FoodLibraryScreen } from '@/features/library';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadFoodLibrary } from '@/lib/platform/library';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Food library · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function FoodLibraryPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Foods" permission="observation:read" />;

  const board = await loadFoodLibrary(await getDb());

  return (
    <PageContainer
      title="Foods"
      description="Every food the record knows about, and the basis its nutrition is stated per."
    >
      {board.ok ? (
        <FoodLibraryScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read the food library" description="The library is unchanged and nothing already logged depends on this page loading. Reloading usually returns it." />
      )}
    </PageContainer>
  );
}
