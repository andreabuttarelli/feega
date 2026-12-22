import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { storeSubscriptionPort } from './store-subscription-db';

const clientFailing = (code: string) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code, message: 'boom' } }) }) }) }) }) as unknown as SupabaseClient;

describe('storeSubscriptionPort.get', () => {
  it('reads as no subscription while the migration is not applied, so web checkout keeps working', async () => {
    expect(await storeSubscriptionPort(clientFailing('42P01')).get('org')).toBeNull();
  });

  it('still fails loudly on any other database error', async () => {
    await expect(storeSubscriptionPort(clientFailing('XX000')).get('org')).rejects.toThrow('unreadable');
  });
});
