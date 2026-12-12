import type { LayoutServerLoad } from './$types';
import { requireAdmin } from '$lib/server/admin/guard';

export const load: LayoutServerLoad = async ({ locals: { safeGetSession } }) => {
  await requireAdmin(safeGetSession);

  return {};
};
