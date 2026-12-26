'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { LinkComponentProvider, type LinkComponentProps } from '@naitikos/design-system';

function RouterLink({ href, className, onClick, children }: LinkComponentProps): ReactNode {
  return (
    <Link href={href} className={className} {...(onClick === undefined ? {} : { onClick })}>
      {children}
    </Link>
  );
}

/**
 * Gives the design system the router's link.
 *
 * The seam existed and nothing was plugged into it, so every tile, list row and
 * empty-state action fell back to a plain anchor and reloaded the whole
 * document, dropping the query cache on the way.
 */
export function LinkProvider({ children }: { readonly children: ReactNode }): ReactNode {
  return <LinkComponentProvider component={RouterLink}>{children}</LinkComponentProvider>;
}
