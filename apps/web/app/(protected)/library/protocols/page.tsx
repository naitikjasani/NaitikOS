/** `/library/protocols` — personal protocols and SOPs (§3.2, §9.2). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { ProtocolLibraryScreen } from '@/features/library';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadProtocolLibrary } from '@/lib/platform/library';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Protocols · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function ProtocolLibraryPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Protocols" permission="observation:read" />;

  const board = await loadProtocolLibrary(await getDb());

  return (
    <PageContainer
      title="Protocols"
      description="The routine engine's definitions, read as documents. Skincare, dental hygiene and supplements all run on the same one."
    >
      {board.ok ? (
        <ProtocolLibraryScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read the protocols" description="Your protocols are still defined and still running — this page neither starts nor stops one. Only the list failed to load." />
      )}
    </PageContainer>
  );
}
