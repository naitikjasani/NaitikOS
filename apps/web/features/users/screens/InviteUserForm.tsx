'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, invitationRequestSchema } from '@naitikos/api';
import { Button, Card, CardBody, Stack, Text, TextField } from '@naitikos/design-system';

function csrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${CSRF_COOKIE_NAME}=`;
  const cookie = document.cookie.split('; ').find((part) => part.startsWith(prefix));
  return cookie === undefined ? null : decodeURIComponent(cookie.slice(prefix.length));
}

export function InviteUserForm(): ReactNode {
  const [email, setEmail] = useState('dhruvimehta3009@gmail.com');
  const [displayName, setDisplayName] = useState('Dhruvi');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setMessage(null);
    setProblem(null);

    const parsed = invitationRequestSchema.safeParse({ email, displayName });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Check the email and display name.');
      return;
    }

    const token = csrfToken();
    if (token === null) {
      setProblem('Reload this page before sending the invitation.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('/api/auth/invitations', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', [CSRF_HEADER_NAME]: token },
        body: JSON.stringify(parsed.data),
      });
      const body = (await response.json()) as {
        readonly data?: { readonly email: string; readonly displayName: string };
        readonly error?: { readonly message?: string };
      };

      if (!response.ok) {
        setProblem(body.error?.message ?? 'The invitation could not be sent.');
        return;
      }

      setMessage(`Invitation sent to ${body.data?.email ?? parsed.data.email}. Their record will start empty.`);
    } catch {
      setProblem('The invitation service did not respond. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card variant="raised">
      <CardBody>
        <form onSubmit={(event) => void submit(event)}>
          <Stack gap="4">
            <Text role="title-3" as="h2">
              Invite a new user
            </Text>
            <Text role="body-sm" tone="secondary">
              They will get their own empty record. Your health, journal, money, and other personal data stay in
              your private store.
            </Text>
            <TextField label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            <TextField label="Display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            {problem !== null ? (
              <div role="alert">
                <Text role="body-sm">{problem}</Text>
              </div>
            ) : null}
            {message !== null ? (
              <div role="status">
                <Text role="body-sm">{message}</Text>
              </div>
            ) : null}
            <div>
              <Button type="submit" disabled={busy}>
                {busy ? 'Sending…' : 'Send invitation'}
              </Button>
            </div>
          </Stack>
        </form>
      </CardBody>
    </Card>
  );
}
