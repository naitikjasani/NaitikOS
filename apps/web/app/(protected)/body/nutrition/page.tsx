/** `/body/nutrition` — §3.2, §4.3. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadNutritionOverview } from '@/lib/platform/nutrition';
import { NutritionOverviewScreen } from '@/features/nutrition';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Nutrition · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function NutritionPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Nutrition" permission="observation:read" />;

  const overview = await loadNutritionOverview(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Nutrition" description="How today is going, and what the protein is made of.">
      {overview.ok ? (
        <NutritionOverviewScreen overview={overview.value} />
      ) : (
        <ErrorState title="Could not read the Nutrition overview" description="Everything logged is still logged and your targets are unchanged. This page only reads; what you see missing here is missing from the view, not from the record." />
      )}
    </PageContainer>
  );
}
