import type { ElementType, HTMLAttributes, ReactNode } from 'react';

import { cn } from '../lib/cn';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/registry';
import { EmptyState, type EmptyStateProps } from './States';
import { Text } from '../primitives/Text';

/**
 * Card — §8.8.
 *
 *   "Cards are the primary container. Four variants, and no more, because
 *    container proliferation is how visual systems lose coherence."
 *
 * | Variant       | Use                                                    |
 * |---------------|--------------------------------------------------------|
 * | `flat`        | Grouping without emphasis. No border, no shadow.       |
 * | `outlined`    | Distinct entity. 1px subtle border.                    |
 * | `raised`      | Elevated content — modals, popovers. Subtle shadow.    |
 * | `interactive` | Whole card is a target. Hover, focus, cursor.          |
 *
 * Adding a fifth variant is a design-system decision, not a component prop.
 *
 * ## `flat` had no rule, and it is the default
 *
 * `.nos-card--flat` did not exist in the stylesheet, so a bare `<Card>` — the
 * most common call in the application — rendered as padding around its
 * children and nothing else. Two ways out: give `flat` a rule, or change the
 * default to `outlined`.
 *
 * Given a rule, and the default left alone. §8.8's table states the default as
 * part of the specification ("No border, no shadow — **the default**"), so
 * changing it is a blueprint change rather than a bug fix, and it would also
 * hand a border to several hundred existing call sites that never asked for
 * one. What `flat` is *for* is "grouping without emphasis", and a group that
 * is visually indistinguishable from the page is not grouping anything — so it
 * now takes the card fill, and still no border and no shadow. That is the
 * smallest change that makes the variant mean what §8.8 says it means.
 *
 * ## Elevation in dark mode
 *
 * §8.7: "elevation is conveyed by lightness, not shadow, since shadows are
 * near-invisible on dark surfaces." `raised` therefore lightens the surface in
 * dark and casts a shadow in light — handled in CSS by the theme, so the
 * component does not branch on it.
 */

export type CardVariant = 'flat' | 'outlined' | 'raised' | 'interactive';

export type CardProps = {
  readonly children?: ReactNode;
  readonly variant?: CardVariant;
  readonly as?: ElementType;
  /**
   * Required when `variant="interactive"`.
   *
   * An interactive card must be a real button or link, not a `<div>` with an
   * `onClick`. This prop exists so the component can render the correct
   * element rather than bolting `role="button"` and a keydown handler onto a
   * div — which is the pattern that reliably breaks keyboard users.
   */
  readonly onActivate?: () => void;
} & Omit<HTMLAttributes<HTMLElement>, 'onClick'>;

export function Card({
  children,
  variant = 'flat',
  as,
  onActivate,
  className,
  ...rest
}: CardProps): ReactNode {
  const isInteractive = variant === 'interactive';
  const Component: ElementType = as ?? (isInteractive ? 'button' : 'div');

  return (
    <Component
      className={cn('nos-card', `nos-card--${variant}`, className)}
      {...(isInteractive
        ? { type: Component === 'button' ? 'button' : undefined, onClick: onActivate }
        : {})}
      {...rest}
    >
      {children}
    </Component>
  );
}

/**
 * ## Why the default size is `title-2` and not the `title-3` §8.3 names
 *
 * §8.3's scale maps `title-3` to "card", and that is what this rendered — at
 * 16px, above body text at 15px. **One pixel of difference between a card's
 * heading and its content**, on a screen that is almost entirely cards, which
 * is most of this application. The weight differs (600 against 400) and
 * nothing else does, so the eye finds no structure and every screen reads as
 * one undifferentiated block. That is the single largest reason the app looks
 * flat.
 *
 * Raised to `title-2` (20/28) deliberately, and the deviation from §8.3 is
 * recorded rather than hidden: §8.3 assigns roles to *purposes*, and the
 * purpose a card header actually serves on these screens is §8.3's "section" —
 * a card here is a section of a pillar overview, not a subordinate block
 * inside one. `size="title-3"` remains available for the case §8.3 had in
 * mind: a card nested inside another card, where a 20px heading would compete
 * with its parent.
 */
export type CardHeaderProps = {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** Actions rendered opposite the title — an overflow menu, a filter. */
  readonly actions?: ReactNode;
  /**
   * A domain glyph beside the title.
   *
   * There was no slot for one, so **no card in the application could carry an
   * icon at all** while the registry held fourteen unused domain glyphs
   * (`domain.sleep`, `domain.medication`, `domain.gym`…). §8.5 requires icons
   * to come from the named map and never to be "the sole carrier of meaning",
   * which is satisfied here by construction: the icon sits beside a required
   * title, so it is decorative and marked as such, and a card with a glyph and
   * no words is not expressible.
   */
  readonly icon?: IconName;
  /** Heading level. Visual size is a separate decision — see `size`. */
  readonly as?: 'h2' | 'h3' | 'h4';
  /**
   * Visual size, independent of heading level.
   *
   * Two options, not the full scale: conflating heading *level* with heading
   * *size* produces either a broken document outline or the wrong type scale,
   * and offering ten sizes produces neither hierarchy nor consistency.
   */
  readonly size?: 'title-2' | 'title-3';
  readonly className?: string;
};

export function CardHeader({
  title,
  description,
  actions,
  icon,
  as = 'h3',
  size = 'title-2',
  className,
}: CardHeaderProps): ReactNode {
  return (
    <div className={cn('nos-card__header', className)}>
      {icon !== undefined && (
        <div className="nos-card__header-icon" aria-hidden="true">
          {/* `label={null}`: the title is the accessible name, and announcing
              the glyph as well would read the heading twice (§8.5). */}
          <Icon name={icon} label={null} size="md" />
        </div>
      )}
      <div className="nos-card__header-text">
        <Text role={size} as={as}>
          {title}
        </Text>
        {description !== undefined && (
          <Text role="body-sm" tone="secondary">
            {description}
          </Text>
        )}
      </div>
      {actions !== undefined && <div className="nos-card__header-actions">{actions}</div>}
    </div>
  );
}

/**
 * The card's content, and its empty state.
 *
 * §8.8: "Every card supports an empty state; **an empty card is a designed
 * state, not a blank rectangle.** Given that this system will legitimately have
 * empty modules for long periods, empty states are a primary design surface
 * rather than an afterthought."
 *
 * The `empty` prop is what makes that structural rather than aspirational. It
 * lives here, on the body, so a card gets the designed state on every variant
 * without four copies of the same conditional at the call site — and because
 * the header and footer stay put, an empty card keeps its title and its action,
 * which is exactly what stops it reading as a broken screen.
 *
 * Emptiness is decided here rather than by the caller passing a flag, because
 * `{items.map(…)}` over an empty array renders an empty array, not `null`, and
 * a caller-supplied `isEmpty` is a second source of truth that drifts from the
 * data the moment a filter is added.
 */
export type CardBodyProps = {
  readonly children?: ReactNode;
  /**
   * Rendered instead of the children when there are none.
   *
   * `EmptyState` requires a description and takes at most one action, so §8.8's
   * "states what would appear here and offers the single action that would
   * populate it" is enforced by the type rather than by review.
   */
  readonly empty?: EmptyStateProps;
  readonly className?: string;
};

export function CardBody({ children, empty, className }: CardBodyProps): ReactNode {
  const isEmpty =
    children === undefined ||
    children === null ||
    children === false ||
    (Array.isArray(children) && children.length === 0);

  return (
    <div className={cn('nos-card__body', className)}>
      {isEmpty && empty !== undefined ? <EmptyState size="sm" {...empty} /> : children}
    </div>
  );
}

export function CardFooter({
  children,
  className,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
}): ReactNode {
  return <div className={cn('nos-card__footer', className)}>{children}</div>;
}
