/**
 * The loading boundary for every protected route.
 *
 * ## What was happening without this file
 *
 * There is a `loading.tsx` at `app/`, and because it sits at the root segment
 * it is the nearest boundary for *everything* below it — including the whole
 * protected tree. So any protected route that suspended tore down the shell:
 * the sidebar, the tab bar and the top bar were all inside the subtree being
 * replaced, and the fallback was a bare five-row skeleton in a `Container`.
 * The operator saw the entire application vanish and come back on every cold
 * segment load, and the navigation they had just clicked disappeared with it.
 *
 * Declaring a boundary *here* — at `(protected)`, below the layout that mounts
 * `AppShell` — moves the Suspense boundary inside `app-shell__content`. The
 * shell renders once and stays rendered; only the page area is replaced. That
 * is also what makes §11.5's budget meaningful, since it is measured from the
 * first paint, and the first paint is now the shell rather than the page.
 *
 * The root boundary still covers the case this one cannot: the protected layout
 * itself suspending while it resolves the session, when there is no shell to
 * preserve yet.
 *
 * ## Why a generic skeleton is correct here and mostly correct elsewhere
 *
 * Almost every page under `(protected)` is a `PageContainer` at the default
 * `content` width opening with a card or two, so this shape is the real shape.
 * Where a pillar genuinely diverges it declares its own — see
 * `mind/loading.tsx` and `timeline/loading.tsx`. Adding one per pillar
 * regardless would be the mistake §8.6 warns about: a skeleton that does not
 * match what loads is worse than none.
 */

import type { ReactNode } from 'react';

import { PageSkeleton } from './_lib/PageSkeleton';

export default function ProtectedLoading(): ReactNode {
  return <PageSkeleton />;
}
