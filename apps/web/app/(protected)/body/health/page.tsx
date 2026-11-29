/** `/body/health` — Health core's overview (§3.2, §4.4). */

import type { ReactNode } from 'react';
import { isoFromMillis, systemClock } from '@naitikos/core';

import { PageContainer } from '@/components/shell';
import { HealthOverviewScreen } from '@/features/health';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadHealthOverview } from '@/lib/platform/health';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Health · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function HealthPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Health" permission="observation:read" />;

  const overview = await loadHealthOverview(await getDb());

  return (
    <PageContainer
      title="Health"
      description="What your clinical state is, what you are taking, and what has actually happened."
    >
      {overview.ok ? (
        <HealthOverviewScreen overview={overview.value} nowIso={isoFromMillis(systemClock.nowMillis())} />
      ) : (
        <ErrorState title="Could not read the Health overview" description="Conditions, medications, labs, symptoms and appointments are all still on record. This page gathers them rather than storing anything of its own, and the gathering is what failed." />
      )}
    </PageContainer>
  );
}
