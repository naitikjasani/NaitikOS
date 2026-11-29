'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { passwordSchema } from '@naitikos/api';
import { Button, Card, CardBody, Stack, Text, TextField } from '@naitikos/design-system';

import { createBrowserSupabase } from '@/lib/supabase/clients';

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
    <Card variant="raised">
      <CardBody>
        <form onSubmit={(event) => void submit(event)}>
          <Stack gap="4">
            <Text role="title-2" as="h1">
              Set your password
            </Text>
            <Text role="body-sm" tone="secondary">
              Your invitation is accepted. Choose a password so you can sign in again later.
            </Text>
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
              <div role="alert">
                <Text role="body-sm">{problem}</Text>
              </div>
            ) : null}
            <div>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save password'}
              </Button>
            </div>
          </Stack>
        </form>
      </CardBody>
    </Card>
  );
}
