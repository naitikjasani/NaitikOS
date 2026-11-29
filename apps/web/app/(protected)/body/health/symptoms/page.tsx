/** `/body/health/symptoms` — the symptom log (§3.2, §4.4). */

import type { ReactNode } from 'react';
import { isoFromMillis, systemClock } from '@naitikos/core';

import { PageContainer } from '@/components/shell';
import { SymptomsScreen } from '@/features/health';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { HEALTH_WINDOW_DAYS, createHealthRepository } from '@/lib/platform/health';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Symptoms · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function SymptomsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Symptoms" permission="observation:read" />;

  const nowMillis = systemClock.nowMillis();
  const symptoms = await createHealthRepository(await getDb()).symptomsBetween(
    isoFromMillis(nowMillis - HEALTH_WINDOW_DAYS * 86_400_000),
    isoFromMillis(nowMillis + 86_400_000),
  );

  return (
    <PageContainer title="Symptoms" description="What happened, how long it lasted, and what you suspected.">
      {symptoms.ok ? (
        <SymptomsScreen symptoms={symptoms.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read the symptom log" description="Every symptom you have logged is still logged. The log is append-only, so a failed read cannot shorten it — only this view of it failed." />
      )}
    </PageContainer>
  );
}
