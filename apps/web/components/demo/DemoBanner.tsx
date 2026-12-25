/**
 * Shown on every page of the demo deployment (lib/demo/mode.ts), above the
 * page and beside the sync banner, so nobody mistakes the sample record for a
 * real one or wonders why their changes are gone tomorrow.
 */

import type { ReactNode } from 'react';
import { Badge, Card, CardBody, Inline, Text } from '@naitikos/design-system';

const SOURCE_URL = 'https://github.com/naitikjasani/NaitikOS';

export function DemoBanner(): ReactNode {
  return (
    <Card variant="outlined">
      <CardBody>
        <Inline gap="2">
          <Badge tone="neutral">Demo</Badge>
          <Text role="body-sm" tone="secondary">
            You&apos;re exploring Ekayu with a fictional person&apos;s sample data. Click around and try
            things; nothing here is real, and changes aren&apos;t kept.{' '}
            <a href={SOURCE_URL} target="_blank" rel="noreferrer">
              See how it&apos;s built
            </a>
          </Text>
        </Inline>
      </CardBody>
    </Card>
  );
}
