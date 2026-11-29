/** `/body/teeth` — §3.2, §4.5. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadTeeth } from '@/lib/platform/teeth';
import { TeethOverviewScreen } from '@/features/teeth';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Teeth · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function TeethPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Teeth" permission="observation:read" />;

  const overview = await loadTeeth(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Teeth" description="What has been done, and am I protecting the work?">
      {overview.ok ? <TeethOverviewScreen overview={overview.value} /> : <ErrorState title="Could not read the Teeth overview" description="Procedures, dental appointments and hygiene history are all still on record. This page assembles them and the assembly failed; none of it was modified." />}
    </PageContainer>
  );
}
