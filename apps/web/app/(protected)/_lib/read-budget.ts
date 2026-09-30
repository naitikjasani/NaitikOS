/**
 * A ceiling on any one server read, shared by every page under `(protected)`.
 *
 * ## Why this exists
 *
 * This is `today/page.tsx`'s `withinBudget`, lifted out. Its doc comment there
 * records the incident that produced it, and it is worth restating because the
 * failure is silent and therefore easy to reintroduce:
 *
 *   "Previously one `Promise.all` with no ceiling: any single slow read held
 *    the whole page until Vercel killed the function at 300 seconds, and the
 *    operator got a skeleton and then silence."
 *
 * A page composed of awaited reads with no ceiling has no failure mode it can
 * describe. It has one behaviour — wait — and the platform decides how long.
 * Five minutes of a held connection is indistinguishable, from the outside,
 * from a page that simply has nothing on it. §8.9's rule that missing data is
 * shown as missing cannot be honoured by a page that never gets to render.
 *
 * ## What it does instead
 *
 * Races the read against {@link READ_BUDGET_MS} and resolves `null` on expiry
 * rather than throwing. `null` is deliberately not an error: the caller's job
 * is to render what it *does* have, and a read that ran out of time is a
 * missing figure with a reason rather than a broken page. Callers that have
 * nothing left to draw pair this with {@link ReadFailed}.
 *
 * Budgeting reads *individually* rather than wrapping a whole `Promise.all` is
 * the part that matters. It makes the right thing degrade: on a page whose
 * cheap reads answer in 40 ms and whose insight battery occasionally does not,
 * a per-read budget costs the insight and nothing else, where a budget on the
 * aggregate costs the page.
 *
 * ## Two things that are easy to get wrong
 *
 * The timer is cleared on both paths. An unresolved `setTimeout` keeps the
 * serverless invocation alive after the response has been sent — the page looks
 * fine and still bills for eight seconds.
 *
 * The timeout is logged through `createConsoleLogger` and never `console`
 * (§5.13, and the `@naitikos/no-sensitive-log` rule that enforces it). The
 * label is a static string chosen by the caller and never a value read from the
 * record, which is what keeps a journal entry out of a hosting provider's log
 * aggregator by construction rather than by care.
 */

import { systemClock } from '@naitikos/core';
import { createConsoleLogger } from '@naitikos/db';

/**
 * Eight seconds.
 *
 * Every query in this application completes in under 100 ms against the hosted
 * database — measured, repeatedly — so this is two orders of magnitude of
 * headroom and still short enough that a person waiting has not yet decided the
 * application is broken. It is not a performance target; it is the point at
 * which giving up and saying so beats continuing to wait.
 */
export const READ_BUDGET_MS = 8_000;

/** §5.13's structured logger. `console` is lint-forbidden, and rightly. */
const readLogger = createConsoleLogger();

/**
 * Resolve `work`, or give up after {@link READ_BUDGET_MS} and resolve `null`.
 *
 * `label` names the read — `'money.networth'`, `'timeline.medical.pack'` — so
 * the next occurrence says which read was slow rather than leaving the whole
 * page under suspicion. It must be a literal, never user content.
 */
export async function withinBudget<T>(label: string, work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const started = systemClock.nowMillis();

  try {
    return await Promise.race([
      work,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          readLogger.error(`read exceeded its budget: ${label}`, {
            component: 'protected.read-budget',
            identifiers: { label, budgetMs: String(READ_BUDGET_MS) },
          });
          resolve(null);
        }, READ_BUDGET_MS);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    const elapsed = systemClock.nowMillis() - started;
    if (elapsed > 1_000) {
      readLogger.warn(`slow read: ${label}`, {
        component: 'protected.read-budget',
        identifiers: { label, elapsedMs: String(elapsed) },
      });
    }
  }
}
