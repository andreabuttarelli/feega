import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { cloudEntry } from '$lib/server/cloud/entry';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { loginPathFor } from '$lib/return-path';

const SEE_OTHER = 303;

export const load: PageServerLoad = async ({ url, cookies, locals: { safeGetSession, db } }) => {
  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    throw redirect(SEE_OTHER, loginPathFor(url));
  }

  return cloudEntry(client, user, cookies.get(ORG_COOKIE) ?? null);
};
