'use client';

/**
 * Grouped lists and page sections (ADR-0023).
 *
 * - `SectionHeader`: the heading over a group of cards.
 * - `ListGroup` and `ListRow`: many small things on one surface, divided by
 *   hairlines, instead of one card each. Twenty-five nights are one list, not
 *   twenty-five boxes.
 * - `CardGroup`: the same surface for records too rich for a row.
 * - `Figures`: a few small readings side by side, on a card of their own or
 *   inside one.
 * - `Disclosure`: a form or a long explanation that opens in place, so a page
 *   leads with what is recorded rather than with a blank form.
 * - `About`: what a page measures and what it cannot tell you, at the bottom,
 *   after the readings.
 */

import { createElement, useState, type ReactNode } from 'react';

import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/registry';
import { cn } from '../lib/cn';
import { Text } from '../primitives/Text';

import { useLinkComponent } from './LinkComponent';

/* =========================================================================
 * SectionHeader
 * ====================================================================== */

export type SectionHeaderProps = {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** One quiet control opposite the title: "Show all", a range picker. */
  readonly action?: ReactNode;
  readonly as?: 'h2' | 'h3';
  readonly id?: string;
  readonly className?: string;
};

export function SectionHeader({
  title,
  description,
  action,
  as = 'h2',
  id,
  className,
}: SectionHeaderProps): ReactNode {
  return (
    <div className={cn('nos-section-header', className)}>
      <div className="nos-section-header__text">
        <Text role="title-2" as={as} {...(id === undefined ? {} : { id })}>
          {title}
        </Text>
        {description !== undefined && (
          <Text role="body-sm" tone="secondary">
            {description}
          </Text>
        )}
      </div>
      {action !== undefined && <div className="nos-section-header__action">{action}</div>}
    </div>
  );
}

/* =========================================================================
 * ListGroup
 * ====================================================================== */

export type ListGroupProps = {
  /** `ListRow` elements. */
  readonly children?: ReactNode;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
  /** A quiet line under the group: what is left out, or how it is counted. */
  readonly footer?: ReactNode;
  /** Accessible name when there is no visible `title`. */
  readonly label?: string;
  readonly className?: string;
};

export function ListGroup({
  children,
  title,
  description,
  action,
  footer,
  label,
  className,
}: ListGroupProps): ReactNode {
  return (
    <div className={cn('nos-list-group', className)}>
      {title !== undefined && (
        <SectionHeader
          title={title}
          {...(description === undefined ? {} : { description })}
          {...(action === undefined ? {} : { action })}
        />
      )}
      <ul className="nos-list" role="list" {...(label === undefined ? {} : { 'aria-label': label })}>
        {children}
      </ul>
      {footer !== undefined && (
        <Text role="caption" tone="secondary" as="div" className="nos-list-group__footer">
          {footer}
        </Text>
      )}
    </div>
  );
}

/* =========================================================================
 * ListRow
 * ====================================================================== */

export type ListRowProps = {
  readonly title: ReactNode;
  /** A second line in the quiet tone. */
  readonly detail?: ReactNode;
  /** The reading, right-aligned with tabular figures. */
  readonly value?: ReactNode;
  readonly icon?: IconName;
  /** Gives the icon another section's colour. */
  readonly pillar?: string;
  /** Makes the row a link. */
  readonly href?: string;
  /** Makes the row a button. With `href` it runs as the link is followed. */
  readonly onSelect?: () => void;
  readonly selected?: boolean;
  /** For a row that opens something below itself. */
  readonly expanded?: boolean;
  /**
   * Controls at the end of the row. They sit beside the row's own link rather
   * than inside it, so a button is never nested in an anchor.
   */
  readonly actions?: ReactNode;
  /** Anything the row holds below its line: notes, badges, an inline form. */
  readonly children?: ReactNode;
  readonly className?: string;
};

export function ListRow({
  title,
  detail,
  value,
  icon,
  pillar,
  href,
  onSelect,
  selected,
  expanded,
  actions,
  children,
  className,
}: ListRowProps): ReactNode {
  const link = useLinkComponent();
  const isTarget = href !== undefined || onSelect !== undefined;

  // Spans, not paragraphs or divs: this can sit inside a `<button>`.
  const content = (
    <>
      {icon !== undefined && (
        <span className="nos-list-row__icon" aria-hidden="true">
          <Icon name={icon} label={null} size="sm" />
        </span>
      )}
      <span className="nos-list-row__text">
        <Text role="body" as="span" className="nos-list-row__title">
          {title}
        </Text>
        {detail !== undefined && detail !== null && (
          <Text role="body-sm" tone="secondary" as="span">
            {detail}
          </Text>
        )}
      </span>
      {value !== undefined && value !== null && (
        <Text role="body" tone="secondary" as="span" className="nos-list-row__value">
          {value}
        </Text>
      )}
      {href !== undefined && (
        <span className="nos-list-row__chevron" aria-hidden="true">
          <Icon name="nav.next" label={null} size="sm" />
        </span>
      )}
    </>
  );

  const mainClass = cn('nos-list-row__main', isTarget && 'nos-list-row__main--target');

  return (
    <li className={cn('nos-list-row', className)} data-pillar={pillar}>
      <div className="nos-list-row__line">
        {href !== undefined ? (
          createElement(link, { href, className: mainClass, onClick: onSelect }, content)
        ) : onSelect !== undefined ? (
          <button
            type="button"
            className={mainClass}
            onClick={onSelect}
            {...(selected === undefined ? {} : { 'aria-pressed': selected })}
            {...(expanded === undefined ? {} : { 'aria-expanded': expanded })}
          >
            {content}
          </button>
        ) : (
          <div className={mainClass}>{content}</div>
        )}
        {actions !== undefined && actions !== null && (
          <div className="nos-list-row__actions">{actions}</div>
        )}
      </div>
      {children !== undefined && children !== null && children !== false && (
        <div className="nos-list-row__below">{children}</div>
      )}
    </li>
  );
}

/* =========================================================================
 * CardGroup
 * ====================================================================== */

/**
 * Joins the cards inside it into one grouped list.
 *
 * For records that are more than a line: a subscription with its badges, its
 * dates and its buttons. Each keeps its own `Card` and everything in it; the
 * group draws one surface around them and a hairline between. `ListRow` is the
 * simpler answer when a record is a title and a value.
 */
export function CardGroup({
  children,
  as: Component = 'div',
  className,
}: {
  readonly children?: ReactNode;
  /** `ul` when the cards inside render as `li`. */
  readonly as?: 'div' | 'ul';
  readonly className?: string;
}): ReactNode {
  return (
    <Component
      className={cn('nos-card-group', className)}
      {...(Component === 'ul' ? { role: 'list' } : {})}
    >
      {children}
    </Component>
  );
}

/* =========================================================================
 * Figures
 * ====================================================================== */

export type FiguresProps = {
  /** `Metric` elements at `size="sm"`. */
  readonly children: ReactNode;
  /** A quiet line under the readings: the window they cover, what is left out. */
  readonly footer?: ReactNode;
  /** Draws a card around them. Leave off inside one. */
  readonly boxed?: boolean;
  readonly className?: string;
};

/** Two or three to a row on a phone; the column width is theirs, not the page's. */
export function Figures({ children, footer, boxed = false, className }: FiguresProps): ReactNode {
  return (
    <div className={cn('nos-figures', boxed && 'nos-figures--boxed', className)}>
      <div className="nos-figures__grid">{children}</div>
      {footer !== undefined && footer !== null && (
        <Text role="body-sm" tone="secondary" as="div">
          {footer}
        </Text>
      )}
    </div>
  );
}

/* =========================================================================
 * Disclosure
 * ====================================================================== */

export type DisclosureProps = {
  readonly title: ReactNode;
  readonly icon?: IconName;
  /** Whether it starts open. After that it belongs to the person. */
  readonly defaultOpen?: boolean;
  readonly children: ReactNode;
  readonly className?: string;
};

/**
 * A native `details`, so it works before hydration, the browser's find-in-page
 * can open it, and what was typed inside survives closing it.
 */
export function Disclosure({
  title,
  icon = 'action.add',
  defaultOpen = false,
  children,
  className,
}: DisclosureProps): ReactNode {
  // Held, not derived: a page that opens its form because nothing is recorded
  // yet must not snap it shut the moment the first record is saved.
  const [open, setOpen] = useState(defaultOpen);

  return (
    <details
      className={cn('nos-disclosure', className)}
      open={open}
      onToggle={(event) => {
        // `toggle` from a nested `details` does not bubble in browsers, but
        // React delegates it; ignore any that is not this element's own.
        if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
      }}
    >
      <summary className="nos-disclosure__summary">
        <span className="nos-list-row__icon" aria-hidden="true">
          <Icon name={icon} label={null} size="sm" />
        </span>
        <Text role="title-3" as="h2" className="nos-disclosure__title">
          {title}
        </Text>
        <span className="nos-disclosure__chevron" aria-hidden="true">
          <Icon name="nav.expand" label={null} size="sm" />
        </span>
      </summary>
      <div className="nos-disclosure__body">{children}</div>
    </details>
  );
}

/* =========================================================================
 * About
 * ====================================================================== */

export type AboutProps = {
  /** Finishes "About": "sleep", "these numbers". */
  readonly topic: string;
  readonly children: ReactNode;
  readonly className?: string;
};

/**
 * Safety caveats do not belong here. Anything a person must know before acting
 * stays beside the reading it qualifies.
 */
export function About({ topic, children, className }: AboutProps): ReactNode {
  return (
    <section className={cn('nos-about', className)}>
      <Text role="title-3" as="h2">
        About {topic}
      </Text>
      <Text role="body-sm" tone="secondary" as="div" className="nos-about__body">
        {children}
      </Text>
    </section>
  );
}
