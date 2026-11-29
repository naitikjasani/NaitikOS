/** `/body/health/labs` — every analyte with a result (§3.2, §4.4). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { LabsScreen } from '@/features/health';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadHealthOverview } from '@/lib/platform/health';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Labs · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function LabsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Labs" permission="observation:read" />;

  const overview = await loadHealthOverview(await getDb());

  return (
    <PageContainer title="Labs" description="Every analyte with a result, and the range printed beside it.">
      {overview.ok ? <LabsScreen analytes={overview.value.analytes} /> : <ErrorState title="Could not read your lab results" description="Your results are stored with the reference range each report printed, and none of that was touched. This is the index over them that failed to load." />}
    </PageContainer>
  );
}
