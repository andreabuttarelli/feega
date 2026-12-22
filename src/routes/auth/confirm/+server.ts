import { redirect } from '@sveltejs/kit';
import type { EmailOtpType } from '@supabase/supabase-js';
import type { RequestHandler } from './$types';
import { HOME_PATH } from '$lib/home-path';
import { createAdminClient } from '$lib/server/supabase-admin';
import { emailUnproven } from '$lib/server/auth/old-account';
import { markProven } from '$lib/server/auth/signup-adapters';

export const GET: RequestHandler = async ({ url, locals: { supabase } }) => {
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  const nextParam = url.searchParams.get('next') ?? HOME_PATH;
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : HOME_PATH;

  if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) {
      throw redirect(303, '/login?error=link');
    }

    const { user } = data;
    if (user && emailUnproven(user)) {
      await markProven(createAdminClient(), user.id).catch(() => undefined);
    }

    throw redirect(303, next);
  }

  throw redirect(303, '/login?error=link');
};
