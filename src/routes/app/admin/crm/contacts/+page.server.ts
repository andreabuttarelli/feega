import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, formOf, orUnavailable } from '$lib/server/crm/scope';
import { addContact, loadBoard } from '$lib/server/crm/use-cases';
import { CRM_HOME } from '$lib/admin/pages';

const BAD_REQUEST = 400;
const SEE_OTHER = 303;

export const load: PageServerLoad = async ({ locals: { safeGetSession }, url, parent }) => {
  await parent();
  const orgId = await crmOrg(safeGetSession);

  return orUnavailable(async () => ({ board: await loadBoard(crmRepo, orgId, url.searchParams, new Date()) }));
};

export const actions: Actions = {
  create: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);
    const outcome = await addContact(crmRepo, orgId, (await formOf(request)).form);
    if (!outcome.ok) {
      return fail(BAD_REQUEST, { error: outcome.error });
    }

    throw redirect(SEE_OTHER, `${CRM_HOME}/contacts/${outcome.id}`);
  }
};
