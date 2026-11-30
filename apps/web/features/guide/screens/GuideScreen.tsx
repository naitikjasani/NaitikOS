import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card, CardBody, Grid, Stack, Text } from '@naitikos/design-system';

const FIRST_STEPS = [
  {
    number: '1',
    title: 'Set up your profile',
    description: 'Add your name and check your time zone and measurement units.',
    href: '/settings/profile',
    action: 'Open profile settings',
  },
  {
    number: '2',
    title: 'Add one thing',
    description: 'Start on Today. Use quick capture to save a note, meal, mood, or activity.',
    href: '/today',
    action: 'Go to Today',
  },
  {
    number: '3',
    title: 'Explore when you need to',
    description: 'Choose an area below. You do not need to fill in every section.',
    href: '/body',
    action: 'Explore the app',
  },
] as const;

const AREAS = [
  {
    title: 'Today',
    description: 'Capture something quickly and see a short view of your day. Daily Close is an optional end-of-day check-in.',
    href: '/today',
    action: 'Open Today',
  },
  {
    title: 'Body',
    description: 'Keep health, sleep, food, workouts, skin, teeth, and body measurements together.',
    href: '/body',
    action: 'Explore Body',
  },
  {
    title: 'Mind',
    description: 'Record mood, journal entries, therapy notes, and practices when you want to.',
    href: '/mind',
    action: 'Explore Mind',
  },
  {
    title: 'Life',
    description: 'Keep goals, reviews, important documents, people, and places.',
    href: '/life',
    action: 'Explore Life',
  },
  {
    title: 'Work',
    description: 'Organize tasks, projects, learning, focus time, career notes, and calendar events.',
    href: '/work',
    action: 'Explore Work',
  },
  {
    title: 'Money',
    description: 'Track accounts, transactions, budgets, subscriptions, shopping, and net worth.',
    href: '/money',
    action: 'Explore Money',
  },
  {
    title: 'Timeline and Insights',
    description: 'Review saved events in date order. Insights can show patterns after enough information has been recorded.',
    href: '/timeline',
    action: 'Open Timeline',
  },
  {
    title: 'Ask',
    description: 'Ask a question about your record. This feature needs AI to be available, switched on, and allowed to use the relevant data.',
    href: '/ask',
    action: 'Open Ask',
  },
  {
    title: 'Library and Settings',
    description: 'Find reference lists in Library. Settings has your profile, privacy, AI choices, data export, and display options.',
    href: '/settings',
    action: 'Open Settings',
  },
] as const;

const IMPORTS = [
  {
    title: 'Health and fitness readings',
    description: 'Import a JSON export from Apple Health or Google Fit, such as heart rate, steps, HRV, or exercise minutes. This is a file import, not an ongoing connection. Apple Health exports XML, which needs converting to JSON first.',
    href: '/body/devices',
    action: 'Import device data',
  },
  {
    title: 'Calendar events',
    description: 'Import an ICS calendar file. Ekayu reads the events and does not change your calendar.',
    href: '/work/calendar',
    action: 'Import a calendar',
  },
  {
    title: 'Bank transactions',
    description: 'Import a CSV file exported from your bank. Ekayu does not connect directly to your bank.',
    href: '/money/transactions',
    action: 'Import transactions',
  },
  {
    title: 'Documents',
    description: 'Add files such as lab reports or prescriptions to your document vault.',
    href: '/life/documents',
    action: 'Open documents',
  },
] as const;

export function GuideScreen({ name = null }: { readonly name?: string | null }): ReactNode {
  return (
    <Stack gap="8">
      <Card variant="flat">
        <CardBody>
          <Stack gap="2">
            <Text role="title-3" as="h2">
              {name === null ? 'Welcome to Ekayu' : `Welcome to Ekayu, ${name}`}
            </Text>
            <Text role="body-sm" tone="secondary">
              Ekayu is your personal place to keep information about your health, routines, work, life, and
              money. Start with what is useful to you. You can skip any section and come back later.
            </Text>
          </Stack>
        </CardBody>
      </Card>

      <section aria-labelledby="guide-first-steps">
        <Stack gap="3">
          <Text role="title-2" as="h2" id="guide-first-steps">
            Your first few minutes
          </Text>
          <Grid gap="4" minColumnWidth="18rem">
            {FIRST_STEPS.map((step) => (
              <Card key={step.number} variant="outlined">
                <CardBody>
                  <Stack gap="2">
                    <Text role="caption" tone="tertiary">
                      STEP {step.number}
                    </Text>
                    <Text role="title-3" as="h3">
                      {step.title}
                    </Text>
                    <Text role="body-sm" tone="secondary">
                      {step.description}
                    </Text>
                    <Link href={step.href} className="nos-inline-link">
                      {step.action} →
                    </Link>
                  </Stack>
                </CardBody>
              </Card>
            ))}
          </Grid>
        </Stack>
      </section>

      <section aria-labelledby="guide-areas">
        <Stack gap="3">
          <Text role="title-2" as="h2" id="guide-areas">
            What each part does
          </Text>
          <Grid gap="4" minColumnWidth="18rem">
            {AREAS.map((area) => (
              <Card key={area.title} variant="outlined">
                <CardBody>
                  <Stack gap="2">
                    <Text role="title-3" as="h3">
                      {area.title}
                    </Text>
                    <Text role="body-sm" tone="secondary">
                      {area.description}
                    </Text>
                    <Link href={area.href} className="nos-inline-link">
                      {area.action} →
                    </Link>
                  </Stack>
                </CardBody>
              </Card>
            ))}
          </Grid>
        </Stack>
      </section>

      <section aria-labelledby="guide-imports">
        <Stack gap="3">
          <Text role="title-2" as="h2" id="guide-imports">
            Bring in information from other apps
          </Text>
          <Text role="body-sm" tone="secondary">
            Imports happen when you choose a file. These services do not stay connected or sync by themselves.
          </Text>
          <Grid gap="4" minColumnWidth="18rem">
            {IMPORTS.map((item) => (
              <Card key={item.title} variant="outlined">
                <CardBody>
                  <Stack gap="2">
                    <Text role="title-3" as="h3">
                      {item.title}
                    </Text>
                    <Text role="body-sm" tone="secondary">
                      {item.description}
                    </Text>
                    <Link href={item.href} className="nos-inline-link">
                      {item.action} →
                    </Link>
                  </Stack>
                </CardBody>
              </Card>
            ))}
          </Grid>
          <Link href="/settings/integrations" className="nos-inline-link">
            See all import options →
          </Link>
        </Stack>
      </section>

      <section aria-labelledby="guide-privacy">
        <Card variant="outlined">
          <CardBody>
            <Stack gap="2">
              <Text role="title-2" as="h2" id="guide-privacy">
                Your information and privacy
              </Text>
              <Text role="body-sm" tone="secondary">
                {name === null ? 'Your record is private to you.' : `${name}, your record is private to you.`} Nobody
                else with an Ekayu account can see it. You can export your data in Settings.
                Photos are encrypted before upload. Documents such as lab reports are stored so the app can read
                and organize their contents.
              </Text>
              <Text role="body-sm" tone="secondary">
                AI is optional. Its data permissions start off, and you can choose separately whether it may use
                measurements, health details, journal writing, or images. If AI is enabled and available, only
                information allowed by those choices can be sent for that feature.
              </Text>
              <Link href="/settings/privacy" className="nos-inline-link">
                Read privacy settings →
              </Link>
            </Stack>
          </CardBody>
        </Card>
      </section>

      <Text role="caption" tone="tertiary">
        You do not need to record everything for Ekayu to be useful. Add information at your own pace and check
        that imported details look right.
      </Text>
    </Stack>
  );
}
