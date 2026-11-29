/** `/life/documents` — the vault (§3.2, §4.11). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { VaultScreen } from '@/features/documents';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { listDocuments } from '@/lib/platform/documents';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Documents · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function DocumentsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Documents" permission="observation:read" />;

  const documents = await listDocuments(await getDb());

  return (
    <PageContainer title="Documents" description="Where the paperwork is, and what it says.">
      {documents.ok ? (
        <VaultScreen documents={documents.value} />
      ) : (
        <ErrorState title="Could not read the vault" description="Every document is still stored and still encrypted. Nothing was decrypted, moved or deleted — this failed while listing what is in there." />
      )}
    </PageContainer>
  );
}
