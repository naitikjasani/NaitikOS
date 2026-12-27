import type { ReactNode } from 'react';
import { SetPasswordForm } from '@/features/auth';
import { PublicShell } from '@/components/shell/PublicShell';

export const metadata = { title: 'Set password · Ekayu' };
export const dynamic = 'force-dynamic';

export default function SetPasswordPage(): ReactNode {
  return (
    <PublicShell
      title="Choose your password"
      description="Your invitation is accepted. This is the last step, and you will use the password to sign in from now on."
    >
      <SetPasswordForm />
    </PublicShell>
  );
}
