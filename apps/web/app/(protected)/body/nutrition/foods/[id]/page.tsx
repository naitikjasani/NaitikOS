/** `/body/nutrition/foods/:id` — one food and every version it has had (§9.2). */

import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';

import { PageContainer } from '@/components/shell';
import { getDb, requireServerPermission } from '@/lib/auth/session';
import { loadFoodDetail } from '@/lib/platform/nutrition';
import { FoodDetailScreen } from '@/features/nutrition';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { foodLabel } from '@naitikos/core';
import { ErrorState } from '@naitikos/design-system';

export const metadata = { title: 'Food · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function FoodDetailPage({
  params,
}: {
  readonly params: Promise<{ readonly id: string }>;
}): Promise<ReactNode> {
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) return <PermissionRevoked title="Food" permission="observation:read" />;

  const { id } = await params;
  const detail = await loadFoodDetail(await getDb(), id);

  if (detail.ok && detail.value === null) notFound();

  return (
    <PageContainer
      title={detail.ok && detail.value !== null ? foodLabel(detail.value.food) : 'Food'}
      description="Versions are added, never edited. A logged meal keeps the numbers it was eaten with."
    >
      {detail.ok && detail.value !== null ? (
        <FoodDetailScreen detail={detail.value} />
      ) : (
        <ErrorState title="Could not read this food" description="Every version of it is still stored, and meals already logged keep the numbers they were eaten with regardless of this page. The read is what failed." />
      )}
    </PageContainer>
  );
}
