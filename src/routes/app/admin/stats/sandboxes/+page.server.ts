import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { requireAdmin } from '$lib/server/admin/guard';
import { loadAbuse, revealEmail, unpause } from '$lib/server/admin/sandbox-abuse';
import { liveAbuse } from '$lib/server/admin/sandbox-abuse-live';
import { NotReady } from '$lib/server/cloud-sandbox/ledger-db';

const BAD_REQUEST = 400;

export const load: PageServerLoad = async ({ parent }) => {
  await parent();

  try {
    return { view: await loadAbuse(liveAbuse()) };
  } catch (error) {
    if (!(error instanceof NotReady)) {
      throw error;
    }

    return { view: null };
  }
};

const formOf = async (request: Request) => new URLSearchParams([...(await request.formData()).entries()].map(([name, value]) => [name, String(value)]));

export const actions: Actions = {
  unpause: async ({ locals: { safeGetSession }, request }) => {
    const admin = await requireAdmin(safeGetSession);
    const outcome = await unpause(liveAbuse(), await formOf(request), (admin as { id: string }).id, Date.now());

    return outcome.ok ? outcome : fail(BAD_REQUEST, { error: outcome.error });
  },

  reveal: async ({ locals: { safeGetSession }, request }) => {
    await requireAdmin(safeGetSession);
    const revealed = await revealEmail(liveAbuse(), await formOf(request));

    return revealed.ok ? revealed : fail(BAD_REQUEST, { error: revealed.error });
  }
};
