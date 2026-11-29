import type { ReactNode } from 'react';
import { PageContainer } from '@/components/shell';
import { PermissionRevoked } from '@/app/(protected)/_lib/access';
import { isPrimaryAccount, requireServerPermission } from '@/lib/auth/session';
import { InviteUserForm } from '@/features/users';

export const metadata = { title: 'People and access · Ekayu' };

export default async function UsersPage(): Promise<ReactNode> {
  const authorized = await requireServerPermission('security:manage');
  if (!authorized.ok || !(await isPrimaryAccount())) {
    return <PermissionRevoked title="People and access" permission="security:manage" />;
  }

  return (
    <PageContainer title="People and access" description="Invite someone to their own private record.">
      <InviteUserForm />
    </PageContainer>
  );
}
