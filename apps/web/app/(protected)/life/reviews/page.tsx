/** `/life/reviews` — §3.2, §4.12. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { ReviewsScreen } from '@/features/reviews';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadReviews } from '@/lib/platform/reviews';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Reviews · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function ReviewsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Reviews" permission="observation:read" />;

  const board = await loadReviews(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer
      title="Reviews"
      description="What actually happened, drafted from the record. The draft is the labour saved; the editing is the point."
    >
      {board.ok ? (
        <ReviewsScreen board={board.value} zone={DEFAULT_PROFILE_ZONE} />
      ) : (
        <ErrorState title="Could not read your reviews" description="Every review you have written is still stored exactly as you left it. This is the index over them that failed, not the writing." />
      )}
    </PageContainer>
  );
}
