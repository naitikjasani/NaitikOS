/** `/life/documents/:id` — the document, and the results it proposes (§4.11). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { DocumentReviewScreen } from '@/features/documents';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadDocument } from '@/lib/platform/documents';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Document · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function DocumentPage({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Document" permission="observation:read" />;

  const { id } = await params;
  const detail = await loadDocument(await getDb(), id);

  return (
    <PageContainer
      title="Document"
      description="Check each value against the report. Nothing is recorded until you confirm it."
    >
      {!detail.ok ? (
        <ErrorState title="Could not read this document" description="The document is still in the vault, unchanged and still encrypted. This failed while reading its record; the file itself was never touched." />
      ) : detail.value === null ? (
        <p>No such document.</p>
      ) : (
        <DocumentReviewScreen detail={detail.value} zone={DEFAULT_PROFILE_ZONE} />
      )}
    </PageContainer>
  );
}
