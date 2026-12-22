import { redirect } from '@sveltejs/kit';
import { RETURN_PARAM, signOutDestination } from '$lib/return-path';
import type { RequestHandler } from './$types';

const SEE_OTHER = 303;

export const POST: RequestHandler = async ({ request, locals: { supabase } }) => {
  const form = await request.formData().catch(() => new FormData());
  await supabase.auth.signOut({ scope: 'local' });
  throw redirect(SEE_OTHER, signOutDestination(String(form.get(RETURN_PARAM) ?? '')));
};
