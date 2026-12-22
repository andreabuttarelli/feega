import { env as publicEnv } from '$env/dynamic/public';
import { createClient } from '$lib/server/db/connect';
import { createAdminClient } from '$lib/server/supabase-admin';
import type { HandoffSession } from '$lib/server/cli-handoff';

const LINK_TYPE = 'magiclink';

async function mintedFor(email: string): Promise<HandoffSession | null> {
  const { data: link, error } = await createAdminClient().auth.admin.generateLink({ type: LINK_TYPE, email });
  const hashed = link?.properties?.hashed_token;
  if (error || !hashed) {
    return null;
  }

  const anon = createClient(publicEnv.PUBLIC_SUPABASE_URL!, publicEnv.PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await anon.auth.verifyOtp({ token_hash: hashed, type: LINK_TYPE });
  const session = data.session;

  return session ? { access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at ?? 0 } : null;
}

export async function cliSessionOf(browser: HandoffSession, email: string | undefined): Promise<HandoffSession> {
  if (!email) {
    return browser;
  }

  return (await mintedFor(email).catch(() => null)) ?? browser;
}
