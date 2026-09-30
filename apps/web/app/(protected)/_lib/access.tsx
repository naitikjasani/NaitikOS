/**
 * What a protected page renders when its own permission check says no.
 *
 * ## The bug this replaces
 *
 * Eighty-nine pages under `(protected)` ended their authorization check with
 * `if (!authorized.ok) return null;`. `null` is not a state — it is the absence
 * of one. The shell painted, the content area stayed empty, and the operator
 * was left looking at a titled page with nothing under it and no way to tell a
 * revoked grant from a domain they had simply never used. `today/page.tsx`
 * names this class of bug exactly: it is "how a transient database failure
 * became an unexplained blank screen in production".
 *
 * ## Why the check is here at all
 *
 * The layout's guard is what redirects a signed-out visitor. The per-page check
 * is what §5.4 means by every data path reaching a single authorization site —
 * a Server Component that reads the record without asking is a second way in.
 * So anyone who reaches *this* component was authenticated when the page
 * started rendering and is not authorized to read what it is about: a grant
 * changed while the tab was open, or a link was followed into a pillar this
 * role never had. Neither is an error, and neither is worth a redirect — the
 * next navigation re-resolves the role in the layout and redirects if it has to.
 *
 * ## The copy
 *
 * §5.12's register, and the specific obligation is to say what is *not* wrong.
 * A page that goes dark on a health record invites the reading that the record
 * went with it. It did not: this is an authorization decision taken before a
 * single row was read, so there is nothing here that could have been changed.
 *
 * `ErrorState` rather than `EmptyState` because this is a system state and not
 * an empty module, and `ErrorState`'s icon is `caution` rather than `critical`
 * — §8.2 keeps critical for destructive actions, and a permission that needs
 * re-granting is not one.
 */

import type { ReactNode } from 'react';
import { ErrorState } from '@naitikos/design-system';

import { PageContainer } from '@/components/shell';

export type PermissionRevokedProps = {
  /**
   * The page's own title, so the header and the breadcrumb trail still say
   * where the operator is. Orientation is the thing a blank body destroyed.
   */
  readonly title?: string;
  /**
   * The permission that was refused, named. Single-operator application: the
   * person reading this is the person who can grant it, and "you need
   * `medical:read`" is actionable where "access denied" is not. It is a
   * constant from the permission matrix, never user content (§5.13).
   */
  readonly permission?: string;
};

export function PermissionRevoked({ title, permission }: PermissionRevokedProps): ReactNode {
  return (
    <PageContainer title={title ?? 'Unavailable'}>
      <ErrorState
        title="This page is not available to your session"
        description={
          permission === undefined
            ? 'Your session is signed in but is not permitted to read this. Nothing here has been changed or lost — the check runs before anything is read. Signing in again re-resolves what you are allowed to see.'
            : `Your session is signed in but does not hold ${permission}, which this page reads under. Nothing here has been changed or lost — the check runs before anything is read. Signing in again re-resolves what you are allowed to see.`
        }
      />
    </PageContainer>
  );
}
