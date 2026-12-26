/**
 * `/today` — the default authenticated route (§3.2).
 *
 * §3.2 lists five regions here: the Now panel, the Daily Close, quick capture,
 * one insight card, and open loops. Three of those exist now; the other two
 * cannot yet and their absence is deliberate rather than incomplete.
 *
 * - **Today's signal** is one insight card, and it now renders — see the note in
 *   `detectors/battery.ts` on why §10.6's sixty-day gate applies to inference
 *   and not to a count. Before there is enough data it says so, which §10.6
 *   requires: "'not enough data yet' is honest and builds trust."
 * - **Open loops** needs domains with unfinished items in them, and the first
 *   one lands in week three.
 *
 * The Close itself is at `/today/close` rather than in a modal here. §3.2
 * suggests a modal; §4.0 requires "a single screen, no scrolling on a phone",
 * and a modal over a page that already has two cards cannot honour that on a
 * small viewport. The route is the honest reading of the constraint that
 * matters more.
 */

import type { ReactNode } from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { Button, Card, CardBody, ErrorState, LoadingState, Stack, Text } from '@naitikos/design-system';
import { dayKeyInZone, systemClock, isoFromMillis } from '@naitikos/core';
import { createDailyCloseRepository, createMetricRepository } from '@naitikos/db';

import { PageContainer } from '@/components/shell';
import { NowPanel, SignalCard, type CloseState } from '@/features/today';
import { getDb, getProfileGreeting, requireServerPermission } from '@/lib/auth/session';
import { greetingTitle } from '@/lib/profile/greeting';
import { DEFAULT_PROFILE_ZONE } from '@/lib/platform/context';
import { loadInsights, topFinding } from '@/lib/platform/insights';
import { withinBudget } from '@/app/(protected)/_lib/read-budget';
import { PulseTiles, TodayTrends } from '@/app/(protected)/_lib/PulseTiles';

export const metadata = { title: 'Today · Ekayu' };
export const dynamic = 'force-dynamic';

/** §1.5's window. Ninety days, and the gate is 25 of 30 during validation. */
const COMPOUNDING_WINDOW_DAYS = 90;

/*
 * The eight-second read ceiling now lives in `_lib/read-budget.ts`.
 *
 * It was written here, for the incident recorded in that file's doc comment,
 * and it stayed here while seventy-two other server-reading pages had no
 * ceiling at all. Moving it out is the whole point of the sweep: the helper is
 * unchanged, this page's three call sites are unchanged, and the pages that
 * needed it most — the consultation pack, the timelines, the insight battery —
 * can now import the same one rather than each growing a variant of it.
 */

async function TodaySummary(): Promise<ReactNode> {
  /*
   * Authorized here as well as in the layout.
   *
   * The layout's guard is what redirects a signed-out visitor; this one is what
   * §5.4 means by a single authorization site being reached on every data path.
   * A Server Component that reads the record without asking is a second way in.
   */
  const authorized = await requireServerPermission('observation:read');
  if (!authorized.ok) {
    /*
     * The layout has already redirected anyone who could hit this, so reaching
     * it means a permission was revoked mid-session. The shell is still there
     * and the next navigation redirects — but saying nothing was the same
     * mistake the registry branch below documents, and it was made here too.
     *
     * An `ErrorState` rather than `_lib/access`'s `PermissionRevoked`, because
     * this component already renders inside the page's `PageContainer` and that
     * one brings its own.
     */
    return (
      <ErrorState
        title="Today is not available to your session"
        description="You are signed in, but this session is not permitted to read observations. Nothing has been changed or lost — the check runs before anything is read. Signing in again re-resolves what you are allowed to see."
      />
    );
  }

  const db = await getDb();
  const zone = DEFAULT_PROFILE_ZONE;
  const dayKey = dayKeyInZone(isoFromMillis(systemClock.nowMillis()), zone);

  const registry = await withinBudget('metric-registry', createMetricRepository(db).registry());
  if (registry === null || !registry.ok) {
    /*
     * Said out loud rather than returned as `null`.
     *
     * This was `return null`, and it is how a transient database failure became
     * an unexplained blank screen in production: the shell painted, the
     * Suspense boundary resolved to nothing, and the operator was left looking
     * at an empty page with no way to tell a broken read from a day with
     * nothing in it. §8.9's rule is that missing data is shown as missing, and
     * the same instinct has to cover the case where the *read itself* failed —
     * an empty render is the one outcome that says nothing at all.
     *
     * Nothing is lost when this happens: the registry is reference data and
     * this is a read path. Retrying is safe and is what the operator will do.
     */
    return (
      <ErrorState
        title="Could not read the metric registry"
        description="Nothing was changed, and nothing recorded is affected — this is a read that failed. Reloading usually resolves it."
      />
    );
  }

  const closes = createDailyCloseRepository(db, registry.value);

  /*
   * Each read is budgeted separately, and the page renders whatever arrived.
   *
   * Previously one `Promise.all` with no ceiling: any single slow read held the
   * whole page until Vercel killed the function at 300 seconds, and the
   * operator got a skeleton and then silence.
   *
   * Budgeting them individually also makes the *right* thing degrade. The Now
   * panel is the reason to open this page; the signal card is §3.2's "at most
   * ONE insight" and is the most expensive read here, because it assembles the
   * whole detector battery. If the insight is what is slow, the Close should
   * still be one tap away — so a missing signal costs the signal and nothing
   * else.
   */
  const [state, compounding, insights] = await Promise.all([
    withinBudget('close-state', closes.stateFor(dayKey, zone)),
    withinBudget('compounding-days', closes.compoundingDays(dayKey, zone, COMPOUNDING_WINDOW_DAYS)),
    withinBudget('insights', loadInsights(db, { toDayKey: dayKey, zone })),
  ]);

  /*
   * Three outcomes, not two — and the third is the one that used to be a lie.
   *
   * A read that exceeded its budget came back as `null` and was rendered as
   * `false`: "you have not closed today", stated with the same confidence as if
   * it had been checked. §8.9's rule is that missing data is shown as missing,
   * and it applies hardest to a page whose entire job is telling the operator
   * what is outstanding. The panel now has a state for "nobody knows", which is
   * the true one.
   */
  const closeState: CloseState =
    state === null || !state.ok
      ? 'unknown'
      : state.value.observations.some((o) => o.metricKey === 'system.daily_close.completed')
        ? 'closed'
        : 'open';

  return (
    <Stack gap="6">
      <NowPanel
        dayKey={dayKey}
        closeState={closeState}
        compoundingDays={compounding !== null && compounding.ok ? compounding.value : null}
        windowDays={COMPOUNDING_WINDOW_DAYS}
      />
      {/* One live figure from each pillar that records one, each in its
          section colour (ADR-0022). */}
      <PulseTiles todayDayKey={dayKey} tiles={['gym', 'sleep', 'mood', 'weight']} />
      {/*
        One card, never two. The cap lives in `topFinding`, server-side, so no
        component can widen it (§3.2).

        When the read did not arrive the card says so rather than disappearing.
        A silently absent card is indistinguishable from a day with no signal,
        and those are opposite facts: one is P6's silence working as designed and
        the other is a query that never came back. The budget above already
        decided this costs the signal and nothing else; saying which is what
        keeps the operator from wondering whether the detectors have stopped.
      */}
      {insights !== null && insights.ok ? (
        <SignalCard
          finding={topFinding(insights.value)}
          insufficient={insights.value.insufficient}
          baseline={insights.value.baseline}
        />
      ) : (
        <Card variant="flat">
          <CardBody>
            <Stack gap="1">
              <Text role="caption" tone="tertiary">
                Today’s signal
              </Text>
              <Text role="body-sm" tone="secondary">
                Today’s signal could not be read. Nothing recorded is affected — the detectors run
                over the record, they do not change it.
              </Text>
            </Stack>
          </CardBody>
        </Card>
      )}
      <TodayTrends todayDayKey={dayKey} />
    </Stack>
  );
}

export default async function TodayPage(): Promise<ReactNode> {
  // Already read by the protected layout in this request, so this costs nothing.
  const greeting = await getProfileGreeting();

  return (
    <PageContainer
      title={greetingTitle(greeting, 'Today')}
      actions={
        greeting !== null && greeting.name === null ? (
          <Button asChild variant="secondary" size="sm">
            <Link href="/settings/profile">Add your name</Link>
          </Button>
        ) : undefined
      }
    >
      {/*
        The Suspense boundary is what lets the shell paint before the two
        database reads finish. Without it the whole page waits on Postgres, and
        §11.5's budget is measured from the first paint rather than from the
        last query.
      */}
      <Suspense fallback={<LoadingState rows={3} label="Loading today" />}>
        <TodaySummary />
      </Suspense>
    </PageContainer>
  );
}
