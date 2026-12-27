/**
 * The sign-in screen.
 *
 * A server component: the form is the only part that needs to be interactive.
 *
 * Two ways on from here and they are not equals. The form is the page; the demo
 * is a row beneath it, for someone who was sent the address and has no account.
 */

import type { ReactNode } from 'react';
import { Card, CardBody, ListGroup, ListRow } from '@naitikos/design-system';

import { PublicShell } from '@/components/shell/PublicShell';
import { SignInForm } from '../components/SignInForm';

export type SignInScreenProps = {
  readonly redirectTo: string;
  /** The public demo, for visitors without an account. Omitted, no link shows. */
  readonly demoUrl?: string;
};

export function SignInScreen({ redirectTo, demoUrl }: SignInScreenProps): ReactNode {
  return (
    <PublicShell
      title="Sign in to Ekayu"
      description="Sleep, training, food, mood and everything else, kept as one private record."
    >
      <Card>
        <CardBody>
          <SignInForm redirectTo={redirectTo} />
        </CardBody>
      </Card>

      {demoUrl === undefined ? null : (
        <ListGroup label="Without an account">
          <ListRow
            title="Explore the demo"
            detail="The whole app with a made-up person's data."
            href={demoUrl}
          />
        </ListGroup>
      )}
    </PublicShell>
  );
}
