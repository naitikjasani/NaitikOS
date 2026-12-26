'use client';

/**
 * Figures: the pieces a pillar overview leads with.
 *
 * - `Meter`: one count against a target the person set.
 * - `LiveTile`: a `Metric` that is also the way into its page.
 * - `PageHero`: the band at the top of an overview — the one figure the page
 *   is about, and its main action.
 * - `Celebrate`: a short burst when something is finished.
 *
 * - `ProgressRing`: the same ratio as a `Meter`, for the one or two figures a
 *   screen leads with.
 *
 * A bar is read more accurately than an angle, so `Meter` is still the default
 * for a ratio and for any row of them. ADR-0023 allows a ring under two
 * conditions: the target is one the person set, and the figure is printed
 * inside it, so nobody has to judge the angle.
 */

import { createElement, useState, type ReactNode } from 'react';

import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/registry';
import { cn } from '../lib/cn';
import { useMotionPreference } from '../motion/preference';
import { Text } from '../primitives/Text';

import { useLinkComponent } from './LinkComponent';
import { Metric, type MetricProps } from './Metric';

/* =========================================================================
 * Meter
 * ====================================================================== */

export type MeterProps = {
  /** What is being counted, in sentence case: "Closes in the last 90 days". */
  readonly label: string;
  readonly value: number;
  /** The target. Must be a real one the person set — never an invented goal. */
  readonly max: number;
  /** The printed figure. Defaults to "57 of 90". */
  readonly figure?: string;
  readonly className?: string;
};

/**
 * The fill is always the accent. The dataviz meter lets the fill carry
 * severity; §8.2 does not, because the thing being counted is usually the
 * person's own behaviour, and a meter that turns amber is a critic.
 *
 * The width transitions only when the value changes. The first render sets it
 * directly, so nothing grows in on load (§8.6).
 */
export function Meter({ label, value, max, figure, className }: MeterProps): ReactNode {
  const safeMax = max > 0 ? max : 1;
  const ratio = Math.max(0, Math.min(1, value / safeMax));
  const printed = figure ?? `${String(value)} of ${String(max)}`;

  return (
    <div className={cn('nos-meter', className)}>
      <div className="nos-meter__labels">
        <Text role="body-sm" tone="secondary">
          {label}
        </Text>
        <Text role="body-sm" className="nos-meter__figure">
          {printed}
        </Text>
      </div>
      <div
        className="nos-meter__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={printed}
      >
        <div className="nos-meter__fill" style={{ inlineSize: `${String(ratio * 100)}%` }} />
      </div>
    </div>
  );
}

/* =========================================================================
 * ProgressRing
 * ====================================================================== */

export type ProgressRingProps = {
  /** What is being counted: "Days closed". The accessible name. */
  readonly label: string;
  readonly value: number;
  /** The target. Must be a real one the person set, never an invented goal. */
  readonly max: number;
  /** The large text inside. Defaults to the value. */
  readonly figure?: string;
  /** The small text under it. Defaults to "of 90". */
  readonly context?: string;
  /** Diameter in pixels. */
  readonly size?: number;
  readonly className?: string;
};

/** Stroke as a share of the diameter, so a ring looks the same at any size. */
const RING_STROKE_RATIO = 0.105;

/** How far round the ring is, from 0 to 1. Past the target it stays full. */
export function ringRatio(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(1, value / max));
}

/**
 * One colour at every value, for the reason `Meter` gives. The arc moves only
 * when the value changes, never on first render (§8.6).
 */
export function ProgressRing({
  label,
  value,
  max,
  figure,
  context,
  size = 132,
  className,
}: ProgressRingProps): ReactNode {
  const stroke = Math.max(6, Math.round(size * RING_STROKE_RATIO));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = ringRatio(value, max);
  const printedFigure = figure ?? String(value);
  const printedContext = context ?? `of ${String(max)}`;

  return (
    <div
      className={cn('nos-ring', className)}
      style={{ inlineSize: size, blockSize: size }}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${printedFigure} ${printedContext}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${String(size)} ${String(size)}`} aria-hidden="true">
        <circle
          className="nos-ring__track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
        />
        {ratio > 0 && (
          <circle
            className="nos-ring__arc"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ratio)}
            // Starts at twelve o'clock.
            transform={`rotate(-90 ${String(size / 2)} ${String(size / 2)})`}
          />
        )}
      </svg>
      <div className="nos-ring__text" aria-hidden="true">
        <span className="nos-ring__figure">{printedFigure}</span>
        <Text role="caption" tone="secondary" as="span">
          {printedContext}
        </Text>
      </div>
    </div>
  );
}

/* =========================================================================
 * LiveTile
 * ====================================================================== */

export type LiveTileProps = {
  readonly href: string;
  /**
   * Gives the tile its own section colour when it sits on another section's
   * page — the Gym tile on the Body overview is ember, not aqua.
   */
  readonly pillar?: string;
  /** A glyph beside the label, in the tile's section colour. */
  readonly icon?: IconName;
  /** A line under the figure: "Last session 2 days ago". */
  readonly footnote?: string;
  readonly className?: string;
} & Pick<MetricProps, 'label' | 'value' | 'unit' | 'precision' | 'series' | 'hint' | 'absent'>;

export function LiveTile({
  href,
  pillar,
  icon,
  footnote,
  className,
  ...metric
}: LiveTileProps): ReactNode {
  const link = useLinkComponent();
  // `createElement` for the same reason as `LinkButton`: the link component is
  // read from context, not created here.
  return (
    <div className={cn('nos-live-tile', className)} data-pillar={pillar}>
      {createElement(
        link,
        { href, className: 'nos-card nos-card--interactive nos-live-tile__link' },
        <span className="nos-live-tile__corner" aria-hidden="true">
          {icon !== undefined && <Icon name={icon} label={null} size="sm" />}
          <Icon name="nav.next" label={null} size="sm" />
        </span>,
        <Metric size="md" {...metric} />,
        footnote === undefined ? null : (
          <Text role="caption" tone="secondary" className="nos-live-tile__footnote">
            {footnote}
          </Text>
        ),
      )}
    </div>
  );
}

/* =========================================================================
 * PageHero
 * ====================================================================== */

export type PageHeroProps = {
  /** What the figure is: "Sessions this week". */
  readonly label: string;
  /** The one number the page is about, already formatted. */
  readonly figure: string;
  /** A short clarifier beside the figure: "of 4 planned". */
  readonly context?: string;
  /** The main action, usually one primary button. */
  readonly action?: ReactNode;
  /** A `ProgressRing`, when the figure counts towards a target the person set. */
  readonly ring?: ReactNode;
  /** Supporting figures under the hero: meters, a small row of metrics. */
  readonly children?: ReactNode;
  readonly className?: string;
};

export function PageHero({
  label,
  figure,
  context,
  action,
  ring,
  children,
  className,
}: PageHeroProps): ReactNode {
  return (
    <section className={cn('nos-hero', className)} aria-label={label}>
      <div className="nos-hero__lead">
        {ring}
        <div className="nos-hero__figure-block">
          <Text role="body-sm" tone="secondary">
            {label}
          </Text>
          <p className="nos-hero__figure">
            <span>{figure}</span>
            {context !== undefined && <span className="nos-hero__context">{context}</span>}
          </p>
        </div>
        {action !== undefined && <div className="nos-hero__action">{action}</div>}
      </div>
      {children !== undefined && <div className="nos-hero__support">{children}</div>}
    </section>
  );
}

/* =========================================================================
 * Celebrate
 * ====================================================================== */

export type CelebrateProps = {
  /**
   * Bursts whenever this changes to a new non-null value — a set id, the
   * date of a finished Close. The value on first render never bursts, so
   * revisiting a page that is already done is quiet.
   */
  readonly when: string | number | null;
  readonly children: ReactNode;
  readonly className?: string;
};

const RAYS = 10;

/**
 * Off under reduced motion and in Calm mode. The burst is decorative and
 * `aria-hidden`; the thing being celebrated must already say so in text.
 */
export function Celebrate({ when, children, className }: CelebrateProps): ReactNode {
  const { celebrations } = useMotionPreference();
  const [seen, setSeen] = useState(when);
  const [burst, setBurst] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Derived during render rather than in an effect: React's pattern for
  // reacting to a prop change without a second commit.
  if (when !== seen) {
    setSeen(when);
    if (when !== null && celebrations) {
      setBurst((count) => count + 1);
      setPlaying(true);
    }
  }

  return (
    <span className={cn('nos-celebrate', className)}>
      {children}
      {playing && (
        <svg
          key={burst}
          className="nos-celebrate__burst"
          viewBox="-50 -50 100 100"
          aria-hidden="true"
          onAnimationEnd={() => {
            setPlaying(false);
          }}
        >
          {Array.from({ length: RAYS }, (_, index) => {
            const angle = (index / RAYS) * Math.PI * 2;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            return (
              <line
                key={index}
                x1={cos * 22}
                y1={sin * 22}
                x2={cos * 34}
                y2={sin * 34}
                className={
                  index % 2 === 0 ? 'nos-celebrate__ray' : 'nos-celebrate__ray nos-celebrate__ray--short'
                }
              />
            );
          })}
        </svg>
      )}
    </span>
  );
}
