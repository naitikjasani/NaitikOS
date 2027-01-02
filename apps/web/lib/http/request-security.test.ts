import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSecurityHeaders, generateNonce } from '@naitikos/api';

import { NONCE_HEADER, requestHeadersWithNonce } from './request-security';

const options = (nonce: string) => ({ nonce, connectSources: ['https://x.supabase.co'] });

describe('requestHeadersWithNonce', () => {
  it('forwards the CSP on the request, so Next can nonce its own scripts', () => {
    // The regression: without this header Next emitted every framework script
    // unnonced, and the browser blocked all of them under 'strict-dynamic'.
    const nonce = generateNonce();
    const forwarded = requestHeadersWithNonce(new Headers(), options(nonce));

    expect(forwarded.get('Content-Security-Policy')).toContain(`'nonce-${nonce}'`);
  });

  it('forwards exactly the CSP the response sends', () => {
    const nonce = generateNonce();
    const forwarded = requestHeadersWithNonce(new Headers(), options(nonce));

    expect(forwarded.get('Content-Security-Policy')).toBe(
      buildSecurityHeaders(options(nonce))['Content-Security-Policy'],
    );
  });

  it('still carries the nonce header the root layout reads', () => {
    const nonce = generateNonce();
    expect(requestHeadersWithNonce(new Headers(), options(nonce)).get(NONCE_HEADER)).toBe(nonce);
  });

  it('keeps the incoming headers, including a refreshed session cookie', () => {
    const source = new Headers({ cookie: 'sb-session=abc', 'accept-language': 'en-GB' });
    const forwarded = requestHeadersWithNonce(source, options(generateNonce()));

    expect(forwarded.get('cookie')).toBe('sb-session=abc');
    expect(forwarded.get('accept-language')).toBe('en-GB');
    // A copy: the proxy rebuilds from `request.headers` at each call site.
    expect(source.has('Content-Security-Policy')).toBe(false);
  });

  it('is what every forwarding path in the proxy uses', () => {
    // The normal path, the Supabase cookie refresh and the demo all forward
    // through `forwardedHeaders`; none may build request headers by hand.
    const proxy = readFileSync(fileURLToPath(new URL('../../proxy.ts', import.meta.url)), 'utf8');
    const forwards = proxy.match(/request:\s*\{\s*headers:\s*([^}]+?)\s*\}/g) ?? [];

    expect(forwards.length).toBeGreaterThanOrEqual(3);
    for (const forward of forwards) expect(forward).toContain('forwardedHeaders(request, nonce)');
    expect(proxy).toContain('requestHeadersWithNonce(request.headers, securityOptions(nonce))');
  });
});
