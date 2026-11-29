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
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<{ readonly name: string; readonly url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setInvite(null);
    setCopied(false);
    setProblem(null);

    const parsed = invitationRequestSchema.safeParse({ email, displayName });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Check the email and display name.');
      return;
    }

    const token = csrfToken();
    if (token === null) {
      setProblem('Reload this page, then create the link again.');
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
        readonly data?: { readonly email: string; readonly displayName: string; readonly inviteUrl: string };
        readonly error?: { readonly message?: string };
      };

      if (!response.ok || body.data === undefined) {
        setProblem(body.error?.message ?? 'The invitation link could not be created.');
        return;
      }

      setInvite({ name: body.data.displayName, url: body.data.inviteUrl });
    } catch {
      setProblem('The invitation service did not respond. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setProblem('Copying was blocked. Select the link and copy it by hand.');
    }
  }

  return (
    <Card variant="raised">
      <CardBody>
        <form onSubmit={(event) => void submit(event)}>
          <Stack gap="4">
            <Text role="title-3" as="h2">
              Invite someone
            </Text>
            <Text role="body-sm" tone="secondary">
              They get their own empty record. Your health, journal, money, and other personal data stay in your
              private store. You get a link to send them yourself, by message or email.
            </Text>
            <TextField label="Email address" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            <TextField label="Display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            {problem !== null ? (
              <div role="alert">
                <Text role="body-sm">{problem}</Text>
              </div>
            ) : null}
            {invite !== null ? (
              <div role="status">
                <Stack gap="2">
                  <Text role="body-sm">
                    Send this link to {invite.name}. It signs them in once, then asks them to choose a password.
                    It stops working after an hour; if that happens, create a new link here.
                  </Text>
                  <TextField label="Invite link" value={invite.url} readOnly onFocus={(event) => event.target.select()} />
                  <div>
                    <Button type="button" variant="secondary" onClick={() => void copy(invite.url)}>
                      {copied ? 'Copied' : 'Copy link'}
                    </Button>
                  </div>
                </Stack>
              </div>
            ) : null}
            <div>
              <Button type="submit" disabled={busy}>
                {busy ? 'Creating link…' : 'Create invite link'}
              </Button>
            </div>
          </Stack>
        </form>
      </CardBody>
    </Card>
  );
}
