'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { passwordSchema } from '@naitikos/api';
import { Button, Card, CardBody, Icon, Stack, Text, TextField } from '@naitikos/design-system';

export function SetPasswordForm(): ReactNode {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setProblem(null);
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Choose a longer password.');
      return;
    }
    if (password !== confirmation) {
      setProblem('The passwords do not match.');
      return;
    }

    setBusy(true);
    // Loaded on submit, not with the page. This is the only browser-side use of
    // the Supabase client, and importing it at the top put the whole client
    // (auth, realtime, storage: about 60 KB compressed) on every page that
    // reaches `@/features/auth`, sign-in and the app shell included.
    const { createBrowserSupabase } = await import('@/lib/supabase/clients');
    const { error } = await createBrowserSupabase().auth.updateUser({ password: parsed.data });
    setBusy(false);
    if (error !== null) {
      setProblem('The password could not be saved. Reload the invitation link and try again.');
      return;
    }
    router.replace('/today');
    router.refresh();
  }

  return (
    <Card>
      <CardBody>
        <form onSubmit={(event) => void submit(event)}>
          <Stack gap="4">
            <TextField
              label="Password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <TextField
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
            {problem !== null ? (
              <div role="alert" className="auth-alert">
                <Icon name="status.error" label={null} size="md" />
                <Text role="body-sm" className="auth-alert__body">
                  {problem}
                </Text>
              </div>
            ) : null}
            <Button type="submit" fullWidth isLoading={busy}>
              {busy ? 'Saving…' : 'Save password'}
            </Button>
          </Stack>
        </form>
      </CardBody>
    </Card>
  );
}
