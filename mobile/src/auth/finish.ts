import { sessionFromCallback } from './callback';
import { supabase } from './supabase';

const exchanged = new Set<string>();

export async function finish(link: string): Promise<string | null> {
  const result = sessionFromCallback(link);
  if (result.kind === 'error') {
    return result.message;
  }

  if (result.kind === 'code') {
    if (exchanged.has(result.code)) {
      return null;
    }

    exchanged.add(result.code);
  }

  const { error } =
    result.kind === 'tokens'
      ? await supabase.auth.setSession({ access_token: result.accessToken, refresh_token: result.refreshToken })
      : await supabase.auth.exchangeCodeForSession(result.code);

  return error?.message ?? null;
}
