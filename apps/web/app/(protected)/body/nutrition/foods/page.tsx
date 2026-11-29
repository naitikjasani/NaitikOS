/** `/body/nutrition/foods` — the food library (§4.3, §9.2). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadFoodLibrary } from '@/lib/platform/nutrition';
import { FoodLibraryScreen } from '@/features/nutrition';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Foods · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function FoodLibraryPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Foods" permission="observation:read" />;

  const foods = await loadFoodLibrary(await getDb());

  return (
    <PageContainer title="Foods" description="Ordered by how often it is eaten, not alphabetically.">
      {foods.ok ? <FoodLibraryScreen foods={foods.value} /> : <ErrorState title="Could not read the food library" description="The library is unchanged. Food versions are added and never edited, so nothing you have already logged could be affected by this — only the list failed." />}
    </PageContainer>
  );
}
