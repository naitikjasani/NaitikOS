/**
 * `/body/nutrition/log` — the ten-second surface (§2.2, §4.3).
 *
 * `PageContainer` carries no description here on purpose. §2.2 gates this
 * module on how fast a meal can be logged, and a paragraph of prose above the
 * picker is a line of copy that costs a scroll on every meal, forever.
 */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadLogSurface } from '@/lib/platform/nutrition';
import { MealLogScreen } from '@/features/nutrition';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Log a meal · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function MealLogPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:write');
  if (!authorized.ok) return <PermissionRevoked title="Log a meal" permission="observation:write" />;

  const surface = await loadLogSurface(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Log a meal">
      {surface.ok ? (
        <MealLogScreen surface={surface.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not open the meal picker" description="Nothing has been logged and nothing was lost — this failed before anything could be entered. Your foods and saved meals are all still there." />
      )}
    </PageContainer>
  );
}
