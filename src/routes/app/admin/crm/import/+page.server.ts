import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { crmRepo } from '$lib/server/crm/supabase-repo';
import { crmOrg, formOf } from '$lib/server/crm/scope';
import { importCsv } from '$lib/server/crm/use-cases';
import { FIRST_OUTREACH_DAY } from '$lib/crm/import';

const BAD_REQUEST = 400;

export const load: PageServerLoad = async ({ locals: { safeGetSession }, parent }) => {
  await parent();
  await crmOrg(safeGetSession);

  return { firstDay: FIRST_OUTREACH_DAY };
};

export const actions: Actions = {
  import: async ({ locals: { safeGetSession }, request }) => {
    const orgId = await crmOrg(safeGetSession);
    const { data, form } = await formOf(request);
    const file = data.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return fail(BAD_REQUEST, { error: 'Choose a CSV file.' });
    }

    const outcome = await importCsv(crmRepo, orgId, await file.text(), form.get('next_action_at'));

    return outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error });
  }
};
