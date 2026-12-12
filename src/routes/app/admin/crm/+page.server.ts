import type { PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, orUnavailable } from '$lib/server/crm/scope';
import { loadBoard } from '$lib/server/crm/use-cases';

export const load: PageServerLoad = async ({ locals: { safeGetSession }, parent }) => {
  await parent();
  const orgId = await crmOrg(safeGetSession);

  return orUnavailable(async () => ({ board: await loadBoard(crmRepo, orgId, new URLSearchParams(), new Date()) }));
};
