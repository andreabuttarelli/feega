import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireAdmin } from '$lib/server/admin/guard';
import { internalDevicesDb } from '$lib/server/admin/internal-devices-db';
import { addDevice, isMissingList, removeDevice, type Outcome } from '$lib/server/admin/internal-devices-actions';

const BAD_REQUEST = 400;

export const load: PageServerLoad = async ({ parent }) => {
  await parent();

  try {
    return { devices: await internalDevicesDb.list() };
  } catch (error) {
    if (!isMissingList(error)) {
      throw error;
    }

    return { devices: null };
  }
};

const answer = (outcome: Outcome) => (outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error }));

const formOf = async (request: Request) => new URLSearchParams([...(await request.formData()).entries()].map(([name, value]) => [name, String(value)]));

export const actions: Actions = {
  add: async ({ locals: { safeGetSession }, request }) => {
    await requireAdmin(safeGetSession);

    return answer(await addDevice(internalDevicesDb, await formOf(request)));
  },

  remove: async ({ locals: { safeGetSession }, request }) => {
    await requireAdmin(safeGetSession);

    return answer(await removeDevice(internalDevicesDb, await formOf(request)));
  }
};
