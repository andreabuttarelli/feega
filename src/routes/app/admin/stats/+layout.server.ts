import type { LayoutServerLoad } from './$types';
import { requireAdmin } from '$lib/server/admin/guard';
import { parseRange } from '$lib/server/admin/stats-range';

export const load: LayoutServerLoad = async ({ locals: { safeGetSession }, url }) => {
  await requireAdmin(safeGetSession);

  return { range: parseRange(url.searchParams, new Date()) };
};
