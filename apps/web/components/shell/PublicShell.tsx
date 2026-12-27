/**
 * The page around every signed-out screen: signing in, finishing an invitation,
 * a link that did not work, no connection.
 *
 * One column to read, beside one picture. The picture is the Ekayu mark drawn
 * large: a single stroke that folds and carries on past the edge of the screen,
 * with the parts of a life resting on it. It shows no figures, because a
 * made-up reading on the door of a health record would be the first thing a
 * person saw and it would not be true.
 *
 * Nothing on it moves (§8.6), and it is hidden from screen readers: the
 * sentence each screen passes says what it shows.
 *
 * A server component with no imports from the signed-in shell, so the offline
 * page can use it and still be cached on its own.
 */

import type { ReactNode } from 'react';
import { Icon, Stack, Text } from '@naitikos/design-system';
import type { IconName } from '@naitikos/design-system';

type Bead = { readonly icon: IconName; readonly pillar: string };

const BEADS: readonly Bead[] = [
  { icon: 'domain.sleep', pillar: 'sleep' },
  { icon: 'domain.gym', pillar: 'gym' },
  { icon: 'domain.nutrition', pillar: 'nutrition' },
  { icon: 'domain.vitals', pillar: 'body' },
  { icon: 'domain.mood', pillar: 'mind' },
  { icon: 'domain.people', pillar: 'life' },
  { icon: 'nav.work', pillar: 'work' },
  { icon: 'nav.money', pillar: 'money' },
];

/*
 * The mark's own proportions, repeated: runs six units apart, half-turns of
 * radius three, a stroke of two (`EkayuMark`). Scaled by twenty here. Both
 * tails leave the drawing, so the line has no visible start or end.
 */
const TALL = 'M60 960V260a60 60 0 0 1 120 0V600a60 60 0 0 0 120 0V200a60 60 0 0 1 120 0V540a60 60 0 0 0 120 0V-160';
/* The phone's strip: the same line hanging from the top of the screen. */
const WIDE = 'M40 -80V120a40 40 0 0 0 80 0V90a40 40 0 0 1 80 0V130a40 40 0 0 0 80 0V90a40 40 0 0 1 80 0V120a40 40 0 0 0 80 0V-80';

function Thread(): ReactNode {
  return (
    <div className="public-thread" aria-hidden="true">
      <div className="public-thread__frame">
        <svg className="public-thread__line public-thread__line--tall" viewBox="0 0 600 800" fill="none">
          <path d={TALL} />
        </svg>
        <svg className="public-thread__line public-thread__line--wide" viewBox="0 0 480 200" fill="none">
          <path d={WIDE} />
        </svg>
        {BEADS.map((bead) => (
          <span key={bead.icon} className="public-thread__bead" data-pillar={bead.pillar}>
            <Icon name={bead.icon} label={null} size="lg" />
          </span>
        ))}
      </div>
    </div>
  );
}

export type PublicShellProps = {
  readonly title: string;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
};

export function PublicShell({ title, description, children }: PublicShellProps): ReactNode {
  return (
    <main className="public-shell" id="main">
      <Thread />
      <div className="public-shell__column">
        <Stack gap="6">
          <Stack gap="2">
            {/* The page's only `h1`, whatever size it is drawn at (§8.3). */}
            <Text role="title-1" as="h1">
              {title}
            </Text>
            {description !== undefined && (
              <Text role="body" tone="secondary" as="div">
                {description}
              </Text>
            )}
          </Stack>
          {children}
        </Stack>
      </div>
    </main>
  );
}
