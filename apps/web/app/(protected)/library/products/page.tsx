/** `/library/products` — the skincare and supplement register (§3.2, §4.2). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { ProductLibraryScreen } from '@/features/library';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadProductLibrary } from '@/lib/platform/library';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Products · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function ProductLibraryPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Products" permission="observation:read" />;

  const board = await loadProductLibrary(await getDb());

  return (
    <PageContainer
      title="Products"
      description="What is registered, what is in the routine, and how long each has been there. Read-only."
    >
      {board.ok ? (
        <ProductLibraryScreen board={board.value} />
      ) : (
        <ErrorState title="Could not read the product register" description="Nothing was added or retired, and anything already logged against a product keeps its link. This is a read that failed." />
      )}
    </PageContainer>
  );
}
