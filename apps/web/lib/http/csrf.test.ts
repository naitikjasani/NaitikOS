import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, verifyCsrf } from '@naitikos/api';

import { sendWrite } from './csrf';

function stub(cookie: string) {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{}')));
  vi.stubGlobal('document', { cookie });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const headersOf = (mock: ReturnType<typeof stub>) => new Headers(mock.mock.calls[0]?.[1]?.headers);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sendWrite', () => {
  it('sends a request that the server check accepts', async () => {
    const mock = stub(`other=1; ${CSRF_COOKIE_NAME}=abc%3D123`);
    await sendWrite('/api/work', { method: 'POST', headers: { Accept: 'application/json' }, body: '{}' });

    const headers = headersOf(mock);
    expect(headers.get('Accept')).toBe('application/json');
    expect(
      verifyCsrf({
        method: 'POST',
        origin: 'https://example.test',
        referer: null,
        expectedOrigin: 'https://example.test',
        cookieToken: 'abc=123',
        headerToken: headers.get(CSRF_HEADER_NAME),
      }),
    ).toEqual({ ok: true });
  });

  it('sends no header when there is no cookie, so the server refuses it', async () => {
    const mock = stub('');
    await sendWrite('/api/work', { method: 'POST' });
    expect(headersOf(mock).has(CSRF_HEADER_NAME)).toBe(false);
  });
});

describe('sendWrite to another origin', () => {
  it.each(['https://elsewhere.test/api/x', '//elsewhere.test/api/x'])('keeps the token back from %s', async (url) => {
    const mock = stub(`${CSRF_COOKIE_NAME}=abc`);
    await sendWrite(url, { method: 'POST' });
    expect(headersOf(mock).has(CSRF_HEADER_NAME)).toBe(false);
  });
});

describe('every client', () => {
  it('never writes with a bare fetch', () => {
    const root = join(import.meta.dirname, '../..');
    const offenders = ['features', 'components', 'lib', 'app']
      .flatMap((folder) =>
        readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' }).map((file) => join(folder, file)),
      )
      .filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.') && !file.endsWith('http/csrf.ts'))
      .filter((file) =>
        /(?<![\w.])fetch\((?:(?!\}\))[\s\S])*?\bmethod\b/.test(readFileSync(join(root, file), 'utf8')),
      );

    expect(offenders).toEqual([]);
  });
});
