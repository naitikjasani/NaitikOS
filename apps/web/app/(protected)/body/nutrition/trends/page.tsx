/** `/body/nutrition/trends` — ninety days of macros (§8.9). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { NUTRITION_TREND_DAYS, loadNutritionTrends } from '@/lib/platform/nutrition';
import { TrendsScreen } from '@/features/nutrition';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Nutrition trends · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function NutritionTrendsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Trends" permission="observation:read" />;

  const trends = await loadNutritionTrends(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Trends" description="Daily totals against the target that was in force on each day.">
      {trends.ok ? (
        <TrendsScreen series={trends.value.series} phase={trends.value.phase} windowDays={NUTRITION_TREND_DAYS} />
      ) : (
        <ErrorState title="Could not read the nutrition trends" description="Nothing on this page is stored — every figure is computed from your log when you open it, and the log is intact. §8.9 holds: a trend that could not be read is shown as missing rather than estimated." />
      )}
    </PageContainer>
  );
}
