import { json } from '@sveltejs/kit';
import { env as publicEnv } from '$env/dynamic/public';
import type { RequestHandler } from './$types';
import { createClient } from '$lib/server/db/connect';

enum Http {
  BadRequest = 400,
  Unauthorized = 401
}

const fail = (error: string, status: Http) => json({ error }, { status });

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const refreshToken = body?.refresh_token;
  if (typeof refreshToken !== 'string' || !refreshToken) {
    return fail('malformed', Http.BadRequest);
  }

  const supabase = createClient(publicEnv.PUBLIC_SUPABASE_URL!, publicEnv.PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
  if (error || !data.session) {
    return fail('refused', Http.Unauthorized);
  }

  const { access_token, refresh_token, expires_at } = data.session;
  return json({ access_token, refresh_token, expires_at });
};
