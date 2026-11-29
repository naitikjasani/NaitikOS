import type { ReactNode } from 'react';
import { SetPasswordForm } from '@/features/auth';
import { PageContainer } from '@/components/shell';

export const metadata = { title: 'Set password · Ekayu' };
export const dynamic = 'force-dynamic';

export default function SetPasswordPage(): ReactNode {
  return (
    <PageContainer title="Finish setting up your account" description="One last step before opening your private record.">
      <SetPasswordForm />
    </PageContainer>
  );
}
