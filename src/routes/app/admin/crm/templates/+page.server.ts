import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, formOf, orUnavailable } from '$lib/server/crm/scope';
import { createTemplate, editTemplate, loadTemplates, removeTemplate, seedTemplates } from '$lib/server/crm/influencer-use-cases';
import type { Outcome } from '$lib/server/crm/use-cases';

const BAD_REQUEST = 400;

const answer = (outcome: Outcome) => (outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error }));

export const load: PageServerLoad = async ({ locals: { safeGetSession }, parent }) => {
  await parent();
  const orgId = await crmOrg(safeGetSession);

  return orUnavailable(async () => ({ templates: await loadTemplates(crmRepo, orgId), influencers: await crmRepo.listInfluencers(orgId) }));
};

export const actions: Actions = {
  create: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await createTemplate(crmRepo, orgId, (await formOf(request)).form));
  },

  update: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);
    const { form } = await formOf(request);

    return answer(await editTemplate(crmRepo, orgId, form.get('id') ?? '', form));
  },

  delete: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await removeTemplate(crmRepo, orgId, (await formOf(request)).form.get('id') ?? ''));
  },

  seed: async ({ locals: { safeGetSession } }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await seedTemplates(crmRepo, orgId));
  }
};
