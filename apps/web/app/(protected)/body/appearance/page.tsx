/** `/body/appearance` — §2.3's aggregate lens over skin, physique, grooming, hair. */

import type { ReactNode } from 'react';
import { ErrorState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { AppearanceScreen } from '@/features/appearance';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadAppearance } from '@/lib/platform/appearance';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Appearance · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function AppearancePage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Appearance" permission="observation:read" />;

  const board = await loadAppearance(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer
      title="Appearance"
      description="Skin and physique over the same ninety days. Two figures next to each other, and no number combining them."
    >
      {board.ok ?
        <AppearanceScreen board={board.value} />
      : <ErrorState title="Could not read the appearance record" description="Nothing was changed. Any measurements and photographs already taken are still stored exactly as they were — this page only reads them, and the read did not come back." />}
    </PageContainer>
  );
}
