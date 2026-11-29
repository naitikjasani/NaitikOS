import 'server-only';

import { createClient } from '@supabase/supabase-js';

import { clientEnv, serverEnv } from '../env';

/** Service-role client for owner-issued invitations only. Never import in UI code. */
export function createSupabaseAdmin() {
  const serviceRoleKey = serverEnv().SUPABASE_SERVICE_ROLE_KEY;
  if (serviceRoleKey === undefined) {
    throw new Error('Invitation email is unavailable until the Supabase service role is configured.');
  }

  return createClient(clientEnv.NEXT_PUBLIC_SUPABASE_URL, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
