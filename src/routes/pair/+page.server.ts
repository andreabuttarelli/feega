import { error, fail } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import type { Actions, PageServerLoad } from './$types';
import { phoneQrOn, PHONE_QR_SWITCH } from '../../../packages/share-protocol/src/phone-link';
import { isHostPublicKey } from '../../../packages/share-protocol/src/host-proof';
import { isSid } from '../../../packages/share-protocol/src/sid';
import { loginPathFor } from '$lib/return-path';
import { PhoneOutcome } from '$lib/phone/outcome';
import { attachPhone, phoneAttachPorts } from '$lib/server/cloud/phone-attach';

const NOT_FOUND = 404;
const BAD_REQUEST = 400;

const switchedOn = () => phoneQrOn(env[PHONE_QR_SWITCH]);

export const load: PageServerLoad = async ({ locals, url }) => {
  if (!switchedOn()) {
    throw error(NOT_FOUND, 'Not found');
  }

  const { user } = await locals.safeGetSession();

  return { signedIn: Boolean(user), loginPath: loginPathFor(url) };
};

export const actions: Actions = {
  open: async ({ locals, request }) => {
    if (!switchedOn()) {
      throw error(NOT_FOUND, 'Not found');
    }

    const { user } = await locals.safeGetSession();
    const db = user ? await locals.db() : null;
    const form = await request.formData();
    const hostId = String(form.get('hostId') ?? '');
    const hostKey = String(form.get('hostKey') ?? '');
    if (!user || !db || !isSid(hostId) || !isHostPublicKey(hostKey)) {
      return fail(BAD_REQUEST, { outcome: PhoneOutcome.KeyMismatch });
    }

    return attachPhone(phoneAttachPorts(db as unknown as SupabaseClient, user.id), { hostId, hostKey }, user.id, Date.now());
  }
};
