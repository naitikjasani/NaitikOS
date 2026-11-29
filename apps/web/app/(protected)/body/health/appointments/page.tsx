/** `/body/health/appointments` — upcoming and past (§3.2, §4.4). */

import type { ReactNode } from 'react';
import { isoFromMillis, systemClock } from '@naitikos/core';

import { PageContainer } from '@/components/shell';
import { AppointmentsScreen } from '@/features/health';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { createHealthRepository } from '@/lib/platform/health';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Appointments · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function AppointmentsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Appointments" permission="observation:read" />;

  const appointments = await createHealthRepository(await getDb()).appointments();

  return (
    <PageContainer title="Appointments" description="What is coming, and the questions worth taking to it.">
      {appointments.ok ? (
        <AppointmentsScreen
          appointments={appointments.value}
          nowIso={isoFromMillis(systemClock.nowMillis())}
          zone={DEFAULT_PROFILE_ZONE}
        />
      ) : (
        <ErrorState title="Could not read your appointments" description="Nothing was booked, moved or cancelled. Everything already in the calendar is still there — this is the list that failed to load." />
      )}
    </PageContainer>
  );
}
