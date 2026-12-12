import { error, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, formOf, orUnavailable } from '$lib/server/crm/scope';
import { bookCall, editContact, loadContact, logEvent, moveStageForm, type Outcome } from '$lib/server/crm/use-cases';

const BAD_REQUEST = 400;
const NOT_FOUND = 404;

const answer = (outcome: Outcome) => (outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error }));

export const load: PageServerLoad = async ({ locals: { safeGetSession }, params, parent }) => {
  await parent();
  const orgId = await crmOrg(safeGetSession);
  const loaded = await orUnavailable(async () => ({ selected: await loadContact(crmRepo, orgId, params.id), today: new Date().toISOString().slice(0, 10) }));
  if (!loaded.unavailable && !loaded.selected) {
    throw error(NOT_FOUND);
  }

  return loaded;
};

export const actions: Actions = {
  update: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await editContact(crmRepo, orgId, params.id, (await formOf(request)).form));
  },

  log: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await logEvent(crmRepo, orgId, params.id, (await formOf(request)).form, new Date()));
  },

  move: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await moveStageForm(crmRepo, orgId, params.id, (await formOf(request)).form, new Date()));
  },

  book: async ({ locals: { safeGetSession }, params, request }) => {
    const orgId = await crmOrg(safeGetSession);

    return answer(await bookCall(crmRepo, orgId, params.id, (await formOf(request)).form, new Date()));
  }
};
