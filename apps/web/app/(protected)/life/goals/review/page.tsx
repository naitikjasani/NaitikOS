/** `/life/goals/review` — the review ritual (§3.2, §4.10). */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { GoalReviewScreen } from '@/features/goals';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadGoalReview } from '@/lib/platform/goals';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Goal review · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function GoalReviewPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Review" permission="observation:read" />;

  const review = await loadGoalReview(await getDb(), DEFAULT_PROFILE_ZONE);

  return (
    <PageContainer title="Review" description="What has changed since you last looked, and what that does not tell you.">
      {review.ok ? <GoalReviewScreen review={review.value} /> : <ErrorState title="Could not assemble the goal review" description="The review is gathered from goals that are all still stored, and nothing is written until you write it. This failed while gathering." />}
    </PageContainer>
  );
}
