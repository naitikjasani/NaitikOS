/** `/settings/capture` — §3.2. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { requireServerPermission } from '@/lib/auth/session';
import { CaptureSettingsScreen } from '@/features/settings';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Capture · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function CaptureSettingsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('settings:write');
  if (!authorized.ok) return <PermissionRevoked title="Capture" permission="settings:write" />;

  return (
    <PageContainer title="Capture" description="What the quick-capture rail offers, and the keyboard shortcuts that reach it.">
      <CaptureSettingsScreen />
    </PageContainer>
  );
}
