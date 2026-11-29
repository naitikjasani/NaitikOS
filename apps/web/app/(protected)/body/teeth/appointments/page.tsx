/** `/body/teeth/appointments` — cadence, as a lens over Health's register (§4.5). */

import type { ReactNode } from 'react';
import { isoFromMillis, systemClock } from '@naitikos/core';

import { PageContainer } from '@/components/shell';
import { DentalAppointmentsScreen } from '@/features/teeth';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadTeeth } from '@/lib/platform/teeth';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Dental appointments · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function DentalAppointmentsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Dental appointments" permission="observation:read" />;

  const overview = await loadTeeth(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Dental appointments" description="How long since the last one, and what is booked.">
      {overview.ok ? (
        <DentalAppointmentsScreen overview={overview.value} nowIso={isoFromMillis(systemClock.nowMillis())} />
      ) : (
        <ErrorState title="Could not read your dental appointments" description="Nothing was booked or cancelled. What is scheduled is still scheduled — only this view of it failed to load." />
      )}
    </PageContainer>
  );
}
