/**
 * The front page, for a visitor who is not signed in.
 *
 * Signed in, `/` never reaches this file: the proxy sends the owner to Today
 * (§3.2). Everyone else used to be redirected to a bare sign-in form, which is
 * the wrong first screen for the people who actually arrive here from a link:
 * someone reading a portfolio or a résumé, who has no account and never will.
 * They get what the app is and the two ways on: sign in, or open the demo.
 *
 * A server component with no interactive parts of its own, so it paints from
 * the HTML alone. It names no account and shows no data (P7), and it inherits
 * the root layout's `noindex`.
 */

import type { ReactNode } from 'react';
import { ListGroup, ListRow } from '@naitikos/design-system';

import { PublicShell } from '@/components/shell/PublicShell';
import { SIGN_IN_PATH } from '@/lib/auth/routes';
import { DEMO_SITE_URL } from '@/lib/demo/mode';

export const metadata = { title: { absolute: 'Ekayu' } };

export default function FrontPage(): ReactNode {
  return (
    <PublicShell
      title="Ekayu"
      description="Sleep, training, food, mood and everything else, kept as one private record."
    >
      <ListGroup label="Get started">
        <ListRow title="Sign in" detail="Open your record." href={SIGN_IN_PATH} />
        <ListRow
          title="Explore the demo"
          detail="The whole app with a made-up person's data. No account needed."
          href={DEMO_SITE_URL}
        />
      </ListGroup>

      <ListGroup label="How it works">
        <ListRow
          icon="status.synced"
          title="Works offline"
          detail="Log a workout with no signal. It saves on the phone and syncs when you're back online, never twice."
        />
        <ListRow
          icon="status.locked"
          title="Private by default"
          detail="The database refuses every request that isn't yours, and nothing is shared."
        />
        <ListRow
          icon="nav.today"
          title="One record, many views"
          detail="Health, habits, work and money on one timeline, so patterns across them show up."
        />
      </ListGroup>
    </PublicShell>
  );
}
