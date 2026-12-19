import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Http, orgRoleOf } from '$lib/server/cloud/access';
import { openOrg } from '$lib/server/cli-auth';
import { listMachines } from '$lib/server/cloud/machines';

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user, orgId } = opened.call;
  const orgRole = await orgRoleOf(supabase, orgId, user.id);
  const machines = await listMachines(supabase, { orgId, userId: user.id, orgRole }, new Date());

  return json({ machines }, { status: Http.Ok });
};
