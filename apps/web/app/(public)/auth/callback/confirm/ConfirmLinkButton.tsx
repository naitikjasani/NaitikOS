'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@naitikos/design-system';

export function ConfirmLinkButton({
  tokenHash,
  type,
  inviteToken,
}: {
  readonly tokenHash: string;
  readonly type: 'invite' | 'magiclink';
  readonly inviteToken: string | null;
}): ReactNode {
  const [busy, setBusy] = useState(false);

  function proceed(): void {
    setBusy(true);
    const url = new URL('/auth/callback', window.location.origin);
    url.searchParams.set('token_hash', tokenHash);
    url.searchParams.set('type', type);
    if (inviteToken !== null) url.searchParams.set('inviteToken', inviteToken);
    url.searchParams.set('confirm', '1');
    window.location.assign(url.toString());
  }

  return (
    <Button type="button" variant="primary" fullWidth disabled={busy} onClick={proceed}>
      {busy ? 'Signing in…' : 'Continue'}
    </Button>
  );
}
