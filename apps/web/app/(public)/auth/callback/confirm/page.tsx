/**
 * /auth/callback/confirm
 *
 * Where an invitation or setup link lands before it is used.
 *
 * The link is single-use. Messaging apps and mail scanners open links to build
 * previews, and a GET that verified the link would spend it on that robot: the
 * first invitation was consumed eleven seconds after it was created, and the
 * person's own click a minute later failed. Nothing here touches the link; the
 * button sends the browser back to the callback with `confirm=1`, which only a
 * person pressing it does. The button is not an anchor, so there is no URL on
 * this page for a crawler to follow.
 */

import type { ReactNode } from 'react';
import { Card, CardBody, Stack, Text } from '@naitikos/design-system';

import { ConfirmLinkButton } from './ConfirmLinkButton';

export const metadata = { title: 'Finish setting up · Ekayu', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

function single(value: string | string[] | undefined): string | null {
  return typeof value === 'string' && value !== '' && value.length <= 512 ? value : null;
}

export default async function ConfirmLinkPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactNode> {
  const params = await searchParams;
  const tokenHash = single(params['token_hash']);
  const type = single(params['type']);
  const inviteToken = single(params['inviteToken']);
  const valid = tokenHash !== null && (type === 'invite' || type === 'magiclink');

  return (
    <main className="auth-shell" id="main">
      <Card className="auth-card">
        <CardBody>
          <Stack gap="6">
            <Stack gap="2">
              <Text role="title-1" as="h1">
                {valid ? 'Finish setting up Ekayu' : 'Sign-in problem'}
              </Text>
              <Text role="body" tone="secondary">
                {valid
                  ? 'Continue to sign in and choose your password. This link works once.'
                  : 'That link is incomplete. Ask the person who sent it for a new one.'}
              </Text>
            </Stack>
            {valid ? <ConfirmLinkButton tokenHash={tokenHash} type={type} inviteToken={inviteToken} /> : null}
          </Stack>
        </CardBody>
      </Card>
    </main>
  );
}
