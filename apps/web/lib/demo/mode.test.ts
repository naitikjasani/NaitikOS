import { afterEach, describe, expect, it, vi } from 'vitest';

import { isDemoMode, isRefusedInDemo } from './mode';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('isDemoMode', () => {
  it('is off unless EKAYU_DEMO is exactly "on"', () => {
    vi.stubEnv('EKAYU_DEMO', '');
    expect(isDemoMode()).toBe(false);
    vi.stubEnv('EKAYU_DEMO', 'true');
    expect(isDemoMode()).toBe(false);
  });

  it('is on for a demo deployment', () => {
    vi.stubEnv('EKAYU_DEMO', 'on');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://ekayu-demo.vercel.app');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'ekayu-demo.vercel.app');
    expect(isDemoMode()).toBe(true);
  });

  it('refuses to run on the real deployment, whichever variable gives it away', () => {
    vi.stubEnv('EKAYU_DEMO', 'on');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://ekayu.vercel.app');
    expect(() => isDemoMode()).toThrow(/production/);

    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://ekayu-demo.vercel.app');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'ekayu.vercel.app');
    expect(() => isDemoMode()).toThrow(/production/);
  });
});

describe('isRefusedInDemo', () => {
  it('refuses account and service routes but lets the session be read', () => {
    expect(isRefusedInDemo('/api/auth/sign-in')).toBe(true);
    expect(isRefusedInDemo('/api/auth/invitations')).toBe(true);
    expect(isRefusedInDemo('/api/jobs/nightly')).toBe(true);
    expect(isRefusedInDemo('/api/media/uploads')).toBe(true);
    expect(isRefusedInDemo('/api/auth/session')).toBe(false);
    expect(isRefusedInDemo('/api/observations')).toBe(false);
  });
});
