'use client';

import {
  createContext,
  createElement,
  useContext,
  type ComponentType,
  type ReactNode,
} from 'react';

import { Button, type ButtonVariant } from './Button';

/**
 * The router seam.
 *
 * ## The problem this exists to solve
 *
 * `EmptyState` could only take a callback action, and the action an empty
 * state actually offers is almost always *navigation* — "Log your first
 * night", "Add an account". A router push behind a `<button>` is not a link:
 * it breaks middle-click, open-in-new-tab, copy-link-address, and the
 * browser's own affordances, and it announces itself to a screen reader as the
 * wrong kind of control. So sixty screens sidestepped the prop and rendered a
 * `<Button asChild><Link>` *beside* the empty state instead, which puts the
 * one action that would populate the card outside the component §8.8 built to
 * hold it.
 *
 * ## Why a context rather than an `href` and a plain `<a>`
 *
 * A plain anchor works, and it also does a full document load in an App
 * Router application — losing client state, the query cache, and the scroll
 * position, on the single button an empty screen offers. This package cannot
 * import `next/link` (§6.2: it may import `@naitikos/shared` and nothing else
 * internal), so the app supplies its own link component once, at the root, and
 * every `href` in the design system routes through it.
 *
 * The default is `'a'`, so nothing breaks in a consumer that never mounts the
 * provider — it degrades to a real, working, slightly slower link rather than
 * to an error. That is the right failure mode for navigation.
 */

/**
 * The props any substitute must accept. Narrow on purpose: the design system
 * asks a link component for navigation and nothing else, so an implementation
 * that needs a `prefetch` or a `scroll` prop is wrapped by the app rather than
 * widened here.
 */
export type LinkComponentProps = {
  readonly href: string;
  readonly className?: string | undefined;
  /** Runs as the link is followed. For closing a sheet, never for navigating. */
  readonly onClick?: (() => void) | undefined;
  readonly children?: ReactNode;
};

export type LinkComponentType = ComponentType<LinkComponentProps>;

/** The default: a real anchor. Correct, just not client-side routed. */
function DefaultLink({ href, className, onClick, children }: LinkComponentProps): ReactNode {
  return (
    <a href={href} className={className} onClick={onClick}>
      {children}
    </a>
  );
}

const LinkComponentContext = createContext<LinkComponentType>(DefaultLink);

export function LinkComponentProvider({
  component,
  children,
}: {
  /** Typically `next/link`. Must accept `href` and render an anchor. */
  readonly component: LinkComponentType;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <LinkComponentContext.Provider value={component}>{children}</LinkComponentContext.Provider>
  );
}

/** The component to render for an in-app `href`. A plain anchor until the app says otherwise. */
export function useLinkComponent(): LinkComponentType {
  return useContext(LinkComponentContext);
}

/**
 * A link wearing a button's clothes.
 *
 * It lives here, next to the context, for a reason worth recording: reading
 * the context is a hook, a hook makes the calling *module* a client module,
 * and `States.tsx` renders on the server on most of the screens that use it.
 * Keeping the hook behind this boundary means an empty state with an `href`
 * costs one small client component rather than moving `EmptyState`,
 * `ErrorState`, and `LoadingState` across the boundary with it.
 *
 * `asChild` rather than a styled anchor: the anchor keeps its own semantics
 * and only borrows the button's appearance, so §8.13's 44px target comes from
 * `.nos-button` and middle-click still works.
 */
export function LinkButton({
  href,
  children,
  variant = 'secondary',
  className,
}: {
  readonly href: string;
  readonly children: ReactNode;
  readonly variant?: ButtonVariant;
  readonly className?: string;
}): ReactNode {
  const link = useLinkComponent();

  return (
    <Button variant={variant} asChild {...(className === undefined ? {} : { className })}>
      {/*
        `createElement` rather than `<Link>`: a capitalised local bound during
        render trips the "components created during render" lint, which is a
        good rule catching the wrong thing here — the component is not being
        *created*, it is being read from a context that changes once, at the
        root, for the lifetime of the app.
      */}
      {createElement(link, { href }, children)}
    </Button>
  );
}
