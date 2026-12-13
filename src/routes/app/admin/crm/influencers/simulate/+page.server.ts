import type { PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, orUnavailable } from '$lib/server/crm/scope';
import { simulateBudget } from '$lib/server/crm/influencer-use-cases';

export const load: PageServerLoad = async ({ locals: { safeGetSession }, url, parent }) => {
  await parent();
  const orgId = await crmOrg(safeGetSession);

  return orUnavailable(async () => simulateBudget(crmRepo, orgId, url.searchParams));
};
