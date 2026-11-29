/** `/body/teeth/hygiene` — the shared routine engine's third consumer (§4.5, §9.2). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadTeeth } from '@/lib/platform/teeth';
import { HygieneScreen } from '@/features/teeth';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Dental hygiene · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function HygienePage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Hygiene" permission="observation:read" />;

  const overview = await loadTeeth(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Hygiene" description="The routine, and how often it actually happens.">
      {overview.ok ? <HygieneScreen overview={overview.value} /> : <ErrorState title="Could not read your hygiene record" description="Every brushing and flossing entry is still stored, and a failed read cannot break a streak. This is the view that did not load, not the record behind it." />}
    </PageContainer>
  );
}
