import { describe, expect, it } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { ensureProfile } from './profiles';

const user = { id: 'u1', email: 'ada.l@example.com', app_metadata: { provider: 'google' }, user_metadata: {} } as unknown as User;

const row = {
  id: 'u1',
  email: 'ada.l@example.com',
  name: 'Provider Ada',
  avatar_url: 'https://g.co/provider.png',
  first_name: null,
  last_name: null,
  avatar_upload_url: null,
  terms_accepted_at: null,
  terms_version: null
};

const dbWith = (stored: Record<string, unknown>) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ...row, ...stored }, error: null }) }) }) }) }) as unknown as Db;

describe('ensureProfile identity', () => {
  it('shows the provider name and picture when nothing was chosen', async () => {
    const profile = await ensureProfile(dbWith({}), user);

    expect(profile.displayName).toBe('Provider Ada');
    expect(profile.picture).toBe('https://g.co/provider.png');
  });

  it('shows the chosen name and the uploaded picture over the provider ones', async () => {
    const profile = await ensureProfile(dbWith({ first_name: 'Ada', last_name: 'Lovelace', avatar_upload_url: 'https://s.co/up.webp' }), user);

    expect(profile.displayName).toBe('Ada Lovelace');
    expect(profile.picture).toBe('https://s.co/up.webp');
  });

  it('shows no picture when the provider has none and nothing was uploaded', async () => {
    expect((await ensureProfile(dbWith({ avatar_url: null }), user)).picture).toBeNull();
  });
});
