'use client';

import { usePathname } from 'next/navigation';
import { useMemo, type ReactNode } from 'react';
import { Divider, Icon, IconButton, Text, cn } from '@naitikos/design-system';

import { useNavigationStore } from '@/lib/stores/navigation.store';
import { BrandLockup } from './BrandLockup';
import { NAV_SECTIONS, navTrail, type NavNode } from './navigation-tree';
import { NavLink, type NavLinkState } from './NavLink';

/**
 * The navigation rail.
 *
 * Absent on a phone, an icon rail from `md`, a labelled and collapsible rail
 * from `lg`. All three states are one component and one markup tree: the rail
 * is hidden and narrowed in CSS rather than unmounted or re-rendered, so
 * crossing a breakpoint costs no re-render, no layout shift, and — the part
 * that matters most — no viewport measurement in JavaScript, which is wrong on
 * first paint and wrong again after a rotate.
 *
 * ## The tablet band
 *
 * 768–1023 used to have no rail at all and a full-width bottom tab bar, which
 * put five ~198px targets along the one edge of a two-handed device a thumb
 * cannot reach while a rail's worth of horizontal room sat unused (§8.4). From
 * `md` the rail shows the eleven surfaces as icons only; the pillar interiors
 * that the labelled rail discloses are reached by breadcrumb or by overview
 * instead, which §3.3 R1's depth cap keeps within one tap either way.
 *
 * `isCollapsed` below is therefore a `lg`-only preference. At `md` the rail is
 * iconic regardless of it, because there is no width at which the labelled
 * version fits.
 *
 * ## What it renders, and why it is not the whole tree
 *
 * §3.2 defines roughly ninety static routes. Rendering them all would be the
 * exact failure §3.1 describes — "sees fourteen mostly-empty sections, feels
 * the weight of everything unmaintained, and closes it" — with the weight
 * multiplied by six.
 *
 * So the rail renders the eleven surfaces always, and exactly one pillar's
 * interior: the one the operator is currently inside. Everything else is one
 * disclosure away, and the whole tree is one ⌘K away. The cost of a route being
 * one interaction distant is small; the cost of ninety rows of other people's
 * unfinished business is that the app stops getting opened.
 *
 * ## Three levels of position
 *
 * On `/body/gym/programs/abc123` the rail shows Body as a branch, Gym expanded
 * beneath it, and Programs marked current. That is the answer to "where am I",
 * and without it a third-level route is indistinguishable from the pillar
 * overview in the navigation.
 *
 * Collapsing hides the labels and narrows the rail. The icons keep their
 * accessible names through `NavLink`'s text, so a collapsed sidebar is still
 * fully navigable by screen reader — §8.5's rule that an icon is never the sole
 * carrier of meaning applies to the collapsed state too.
 */
export function Sidebar(): ReactNode {
  const pathname = usePathname();
  const isCollapsed = useNavigationStore((state) => state.isSidebarCollapsed);
  const toggleSidebar = useNavigationStore((state) => state.toggleSidebar);

  const trail = useMemo(() => navTrail(pathname), [pathname]);
  const onTrail = useMemo(() => new Set(trail.hrefs), [trail]);

  return (
    <nav
      className={cn('sidebar', isCollapsed && 'is-collapsed')}
      aria-label="Primary"
      data-collapsed={isCollapsed}
      // Read by AppShell's focus management: focus sitting inside a navigation
      // region is focus the operator has just spent, and is safe to move.
      data-shell-nav
    >
      {/*
        The wordmark and its collapse control are hidden at `md` (see
        shell.css): neither has anything to do in a 3.75rem rail, and the top
        bar carries the product name at that width, so exactly one copy is on
        screen at every width.
      */}
      <div className="sidebar__brand">
        {/*
          The lockup, not a bare `<Text role="title-3">`.

          `title-3` is the role a *card heading* uses, so until now the name of
          the product was set identically to the phrase "Latest vitals". The
          mark is what distinguishes chrome from content here; it is decorative
          beside the wordmark and labelled as such inside `BrandLockup` (§8.5).

          Still absent when collapsed. The rail is 2.75rem of usable width at
          that point and the mark plus its 8px separation plus the collapse
          control does not fit inside it — and a mark clipped by
          `overflow: hidden` is worse than no mark. The top bar carries the
          name below `lg`, so the only width with no visible brand is a
          desktop rail the operator has deliberately narrowed.
        */}
        {!isCollapsed && <BrandLockup size="md" />}
        <IconButton
          icon={isCollapsed ? 'nav.forward' : 'nav.back'}
          label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          size="sm"
          onClick={toggleSidebar}
        />
      </div>

      <Divider className="sidebar__rule" />

      {/*
        The scroller is this element rather than the whole rail, so the brand
        and its collapse control stay put. `overscroll-behavior: contain` in CSS
        stops a flick at the end of a long pillar from scrolling the page behind
        it, which reads as the navigation throwing the operator out of place.
      */}
      <div className="sidebar__scroll">
        {NAV_SECTIONS.map((section) => {
          const headingId = `sidebar-section-${section.id}`;
          return (
            <div className="sidebar__section" key={section.id}>
              {/*
                A real heading, and kept in the accessibility tree even when the
                rail is collapsed — a screen-reader user navigating by heading
                should not lose the surface/pillar distinction (§3.1) just
                because a sighted user reclaimed 150px.
              */}
              <Text
                role="caption"
                tone="tertiary"
                as="h2"
                id={headingId}
                className={cn('sidebar__section-heading', isCollapsed && 'nos-visually-hidden')}
              >
                {section.label}
              </Text>
              <ul className="sidebar__list" aria-labelledby={headingId}>
                {section.items.map((item) => (
                  <SidebarNode
                    key={item.href}
                    node={item}
                    depth={0}
                    onTrail={onTrail}
                    currentHref={trail.currentHref}
                    isCollapsed={isCollapsed}
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

function stateFor(
  href: string,
  currentHref: string | null,
  onTrail: ReadonlySet<string>,
): NavLinkState {
  if (href === currentHref) return 'current';
  return onTrail.has(href) ? 'branch' : 'idle';
}

/**
 * One row, plus its subtree when that subtree is relevant.
 *
 * Disclosure is only offered at depth 0. Two reasons: a chevron at every level
 * puts three of them in a 15rem rail, and §3.3 R1 caps depth at three anyway,
 * so the deepest list is always reachable by opening one thing. Below depth 0
 * the subtree follows the route and nothing else.
 */
function SidebarNode({
  node,
  depth,
  onTrail,
  currentHref,
  isCollapsed,
}: {
  readonly node: NavNode;
  readonly depth: number;
  readonly onTrail: ReadonlySet<string>;
  readonly currentHref: string | null;
  readonly isCollapsed: boolean;
}): ReactNode {
  const override = useNavigationStore((state) => state.navGroupOverrides[node.href]);
  const toggleNavGroup = useNavigationStore((state) => state.toggleNavGroup);

  // Two levels and no more (ADR-0022): a sub-area's own pages are tabs on the
  // page (`SectionTabs`), not a third indented list in the rail.
  const children = depth === 0 ? (node.children ?? []) : [];
  const isOpenByRoute = onTrail.has(node.href);
  const isTopLevel = depth === 0;
  const canDisclose = isTopLevel && children.length > 0 && !isCollapsed;
  const isOpen = children.length > 0 && !isCollapsed && (isTopLevel ? (override ?? isOpenByRoute) : isOpenByRoute);

  // Derived from the href rather than `useId`, so the value is identical on the
  // server and the client and survives the rail being collapsed and reopened.
  const panelId = `sidebar-panel${node.href.replaceAll('/', '-')}`;

  return (
    <li className={cn('sidebar__node', isOpen && 'is-open')}>
      <div className="sidebar__row">
        <NavLink
          href={node.href}
          label={node.label}
          icon={node.icon}
          variant={isTopLevel ? 'sidebar' : 'subnav'}
          state={stateFor(node.href, currentHref, onTrail)}
        />
        {canDisclose && (
          <button
            type="button"
            className="sidebar__disclosure"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => {
              toggleNavGroup(node.href, isOpenByRoute);
            }}
          >
            {/*
              The label names the target, not the icon. "Expand" alone in a list
              of eleven identical chevrons tells a screen-reader user nothing
              about which one they are on.
            */}
            <span className="nos-visually-hidden">
              {isOpen ? `Collapse ${node.label}` : `Expand ${node.label}`}
            </span>
            <Icon name={isOpen ? 'nav.collapse' : 'nav.expand'} label={null} size="sm" />
          </button>
        )}
      </div>

      {isOpen && (
        <ul id={panelId} className="sidebar__sublist" data-depth={depth + 1}>
          {children.map((child) => (
            <SidebarNode
              key={child.href}
              node={child}
              depth={depth + 1}
              onTrail={onTrail}
              currentHref={currentHref}
              isCollapsed={isCollapsed}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
