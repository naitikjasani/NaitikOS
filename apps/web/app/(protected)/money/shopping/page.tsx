/** `/money/shopping` — §3.2, §4.9. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { ShoppingScreen } from '@/features/money';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadShopping } from '@/lib/platform/money';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Shopping · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function ShoppingPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Shopping" permission="observation:read" />;

  const board = await loadShopping(await getDb());

  return (
    <PageContainer
      title="Shopping"
      description="A list and a purchase history, because they are one thing at two moments."
    >
      {board.ok ? (
        <ShoppingScreen board={board.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read the shopping list" description="Nothing was added, bought or ticked off. The list is exactly as you left it — this is the read that failed." />
      )}
    </PageContainer>
  );
}
