/** `/body/health/vitals` — capture and history (§3.2, §4.4). */

import type { ReactNode } from 'react';
import { isoFromMillis, pairReadings, systemClock } from '@naitikos/core';

import { PageContainer } from '@/components/shell';
import { VitalsScreen } from '@/features/health';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { HEALTH_WINDOW_DAYS, createHealthRepository } from '@/lib/platform/health';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Vitals · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function VitalsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Vitals" permission="observation:read" />;

  const nowMillis = systemClock.nowMillis();
  const vitals = await createHealthRepository(await getDb()).vitalsBetween(
    isoFromMillis(nowMillis - HEALTH_WINDOW_DAYS * 86_400_000),
    isoFromMillis(nowMillis + 86_400_000),
  );

  return (
    <PageContainer title="Vitals" description="Blood pressure, resting heart rate, temperature, oxygen saturation.">
      {vitals.ok ? (
        <VitalsScreen readings={pairReadings(vitals.value)} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read your vitals" description="Every reading is still stored exactly as it was entered, and nothing on this page is derived or recalculated. §8.9 applies — a value that could not be read is missing, not zero." />
      )}
    </PageContainer>
  );
}
