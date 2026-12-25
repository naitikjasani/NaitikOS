/**
 * Demo mode: the whole app, signed in as a fictional person, on an in-process
 * database of synthetic data. Turned on by `EKAYU_DEMO=on` and nothing else.
 *
 * It exists so that people who are not invited — recruiters, reviewers — can
 * see what Ekayu does. It runs as a **separate deployment** with no connection
 * string and no Supabase project, so it cannot reach the real record even by
 * mistake: there is nothing configured for it to reach.
 *
 * ## The safety catch
 *
 * Demo mode replaces sign-in with a fixed identity. On the real deployment that
 * would publish the record, so it refuses to start where the production domain
 * is configured. A flag set on the wrong Vercel project fails loudly instead of
 * opening the door.
 */

const DEMO_FLAG = 'EKAYU_DEMO';

/** The real app's hostname. Demo mode will never run under it. */
const PRODUCTION_HOSTS: ReadonlySet<string> = new Set(['ekayu.vercel.app']);

/**
 * Where the public demo lives. The real sign-in page links here, so visitors
 * who have no account can still see the app.
 */
export const DEMO_SITE_URL = 'https://ekayu-demo.vercel.app';

/** Routes that only make sense with a real account: refused in the demo. */
const DEMO_REFUSED_PREFIXES = ['/api/auth/', '/api/jobs/', '/api/media/uploads'] as const;

/** The one auth route the demo answers, so the client can read its session. */
const DEMO_ALLOWED_AUTH_ROUTE = '/api/auth/session';

function hostOf(url: string | undefined): string | null {
  if (url === undefined || url === '') return null;
  try {
    return new URL(url.includes('://') ? url : `https://${url}`).hostname;
  } catch {
    return null;
  }
}

export function isDemoMode(): boolean {
  if (process.env[DEMO_FLAG] !== 'on') return false;

  const configured = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env['VERCEL_PROJECT_PRODUCTION_URL'],
  ].map(hostOf);
  if (configured.some((host) => host !== null && PRODUCTION_HOSTS.has(host))) {
    throw new Error(`${DEMO_FLAG}=on is set on the production deployment. Refusing to start demo mode.`);
  }
  return true;
}

/** Whether a path is one the demo refuses (it needs a real account or service). */
export function isRefusedInDemo(pathname: string): boolean {
  if (pathname === DEMO_ALLOWED_AUTH_ROUTE) return false;
  return DEMO_REFUSED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export const DEMO_REFUSAL_MESSAGE = 'This is a demo with sample data, so this action is turned off.';
