/** `/body/skin/treatments` — treatment courses and the cumulative dose. */

import type { ReactNode } from 'react';
import { ErrorState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { TreatmentsScreen } from '@/features/skin';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadTreatments } from '@/lib/platform/treatments';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Treatments · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function TreatmentsPage(): Promise<ReactNode> {
  /* `medical:read`, not `observation:read`. A treatment course is clinical, and
   * §5.4 splits the two so a narrower grant cannot reach it. */
  const authorized = await requireServerPermission('medical:read');
  if (!authorized.ok) return <PermissionRevoked title="Treatments" permission="medical:read" />;

  const board = await loadTreatments(await getDb());

  return (
    <PageContainer
      title="Treatments"
      description="Courses run, and how much has been taken across all of them. The total, not a dose per kilogram and not a figure measured against a threshold."
    >
      {board.ok ?
        <TreatmentsScreen board={board.value} />
      : <ErrorState title="Could not read the treatment record" description="The treatments you are on, when each started and what was stopped are all unchanged. Only this view of the record failed to load." />}
    </PageContainer>
  );
}
