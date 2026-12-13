import { error, fail } from '@sveltejs/kit';
import { TemplateAudience } from '$lib/crm/email-templates';
import type { Actions, PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, formOf, orUnavailable } from '$lib/server/crm/scope';
import { editInfluencer, loadInfluencer, loadTemplates, logInfluencerEvent, markSent, prepareEmail } from '$lib/server/crm/influencer-use-cases';
import type { Outcome } from '$lib/server/crm/use-cases';

const BAD_REQUEST = 400;
const NOT_FOUND = 404;

const answer = (outcome: Outcome) => (outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error }));

export const load: PageServerLoad = async ({ locals: { safeGetSession }, params, parent }) => {
  await parent();
  const orgId = await crmOrg(safeGetSession);
  const loaded = await orUnavailable(async () => ({ selected: await loadInfluencer(crmRepo, orgId, params.id), templates: (await loadTemplates(crmRepo, orgId)).filter((template) => template.audience === TemplateAudience.Influencer) }));
  if (!loaded.unavailable && !loaded.selected) {
    throw error(NOT_FOUND);
  }

  return loaded;
};

export const actions: Actions = {
  update: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await editInfluencer(crmRepo, orgId, params.id, (await formOf(request)).form));
  },

  log: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await logInfluencerEvent(crmRepo, orgId, params.id, (await formOf(request)).form, new Date()));
  },

  prepare: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);
    const outcome = await prepareEmail(crmRepo, orgId, params.id, (await formOf(request)).form.get('template_id') ?? '');

    return outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error });
  },

  sent: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await markSent(crmRepo, orgId, params.id, (await formOf(request)).form, new Date()));
  }
};
