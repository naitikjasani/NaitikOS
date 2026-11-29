/**
 * One server read, under a ceiling, inside a Suspense boundary.
 *
 * ## What this composes, and why it is one component
 *
 * Three things that have to happen together on a page whose data comes from
 * Postgres, and that were happening on exactly one page out of a hundred and
 * twelve:
 *
 * 1. The read is raced against {@link withinBudget}'s ceiling, so a hung query
 *    costs a section rather than the whole invocation.
 * 2. The awaiting happens *below* a `Suspense` boundary the caller places, so
 *    the shell and the page header paint before the database answers.
 * 3. A read that failed or expired renders written copy — never a
 *    `DomainError.message`, which `domain-error.ts` declares developer-facing
 *    and §5.13 keeps out of the interface.
 *
 * Separating them is what went wrong before: awaiting in the page body made
 * (2) impossible, and once the page could not stream there was no reason to
 * budget, and once nothing was budgeted a failure had no shape to render. They
 * are one component because they are one decision.
 *
 * ## Timeout and failure are told apart
 *
 * §8.9(3) — missing data is shown as missing — and the same instinct applies to
 * *why* it is missing. "The query errored" and "the query is still running and
 * we stopped waiting" call for different next actions from the operator, and a
 * single sentence covering both would be true of neither.
 *
 * ## Usage
 *
 * ```tsx
 * <Suspense fallback={<LoadingState rows={4} label="Loading transactions" />}>
 *   <BudgetedRead
 *     label="money.transactions"
 *     read={() => loadTransactions(await getDb(), zone)}
 *     title="Could not read your transactions"
 *     description="Every transaction is still recorded, unchanged."
 *   >
 *     {(board) => <TransactionsScreen board={board} zone={zone} />}
 *   </BudgetedRead>
 * </Suspense>
 * ```
 *
 * `read` is a thunk rather than a promise so the query is not issued until this
 * component renders — a promise created in the page body would start the work
 * above the boundary and defeat the point.
 *
 * Both components stay server-side. The render prop crosses no client boundary,
 * so passing a function as `children` is free here in a way it would not be
 * across `'use client'`.
 */

import type { ReactNode } from 'react';
import type { Result } from '@naitikos/shared';
import { ErrorState } from '@naitikos/design-system';

import { READ_BUDGET_MS, withinBudget } from './read-budget';

export type BudgetedReadProps<T> = {
  /** A literal naming the read, for §5.13's log. Never user content. */
  readonly label: string;
  readonly read: () => Promise<Result<T, unknown>>;
  /** Written copy for the failure. §5.12's register — say what is *not* wrong. */
  readonly title: string;
  readonly description: string;
  readonly children: (value: T) => ReactNode;
};

export async function BudgetedRead<T>({
  label,
  read,
  title,
  description,
  children,
}: BudgetedReadProps<T>): Promise<ReactNode> {
  const result = await withinBudget(label, read());

  if (result === null) {
    return (
      <ErrorState
        title={title}
        description={`${description} This read passed its ${String(READ_BUDGET_MS / 1_000)}-second ceiling rather than failing outright, so it may simply be a slow moment — trying again is safe.`}
      />
    );
  }

  if (!result.ok) {
    return <ErrorState title={title} description={description} />;
  }

  return <>{children(result.value)}</>;
}
