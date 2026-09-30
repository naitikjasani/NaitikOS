/** `/settings/appearance` — §3.2. */

import type { ReactNode } from 'react';

import { PageContainer } from '@/components/shell';
import { requireServerPermission } from '@/lib/auth/session';
import { AppearanceSettingsScreen } from '@/features/settings';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';

export const metadata = { title: 'Appearance · Ekayu' };
export const dynamic = 'force-dynamic';

export default async function AppearanceSettingsPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('settings:write');
  if (!authorized.ok) return <PermissionRevoked title="Appearance" permission="settings:write" />;

  return (
    <PageContainer title="Appearance" description="Theme, density and motion — and an honest account of which of the three this application actually acts on.">
      <AppearanceSettingsScreen />
    </PageContainer>
  );
}
