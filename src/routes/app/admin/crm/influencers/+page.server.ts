import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, formOf, orUnavailable } from '$lib/server/crm/scope';
import { importInfluencers, loadInfluencers, moveInfluencer, setInfluencerCost } from '$lib/server/crm/influencer-use-cases';
import type { Outcome } from '$lib/server/crm/use-cases';

const BAD_REQUEST = 400;

const answer = (outcome: Outcome) => (outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error }));

export const load: PageServerLoad = async ({ locals: { safeGetSession }, url, parent }) => {
  await parent();
  const orgId = await crmOrg(safeGetSession);

  return orUnavailable(async () => ({ board: await loadInfluencers(crmRepo, orgId, url.searchParams) }));
};

export const actions: Actions = {
  stage: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);
    const { form } = await formOf(request);

    return answer(await moveInfluencer(crmRepo, orgId, form.get('id') ?? '', form));
  },

  cost: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);
    const { form } = await formOf(request);

    return answer(await setInfluencerCost(crmRepo, orgId, form.get('id') ?? '', form));
  },

  import: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);
    const { data, form } = await formOf(request);
    const file = data.get('file');
    const text = form.get('json')?.trim() || (file instanceof File ? await file.text() : '');
    if (!text) {
      return fail(BAD_REQUEST, { error: 'Paste JSON or choose a file.' });
    }

    const outcome = await importInfluencers(crmRepo, orgId, text);

    return outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error });
  }
};
