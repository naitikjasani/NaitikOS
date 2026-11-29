/** `/body/devices` — wearable ingestion and what it has put in the record (§2.3). */

import type { ReactNode } from 'react';
import { ErrorState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadDevices } from '@/lib/platform/devices';
import { DevicesScreen } from '@/features/devices';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Devices · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function DevicesPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:write');
  if (!authorized.ok) return <PermissionRevoked title="Devices" permission="observation:write" />;

  const board = await loadDevices(await getDb());

  return (
    <PageContainer
      title="Devices"
      description="What a wearable has put in the record, and how to put more of it there."
    >
      {board.ok ?
        <DevicesScreen board={board.value} />
      : <ErrorState title="Could not read the device data" description="Nothing was synced, paired or disconnected — this page only reads. Whatever your devices have already sent is still in the record." />}
    </PageContainer>
  );
}
