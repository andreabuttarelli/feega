import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/admin/guard';
import { loadTimeline } from '$lib/server/admin/stats-errors';
import { timelineSource } from '$lib/server/admin/stats-usage-live';
import type { RequestHandler } from './$types';

const NOT_FOUND = 404;
const BAD_REQUEST = 400;

export const GET: RequestHandler = async ({ locals: { safeGetSession }, url }) => {
  await requireAdmin(safeGetSession);

  const id = url.searchParams.get('id');

  if (!id) {
    throw error(BAD_REQUEST);
  }

  const timeline = await loadTimeline(timelineSource, id);

  if (!timeline) {
    throw error(NOT_FOUND);
  }

  return json(timeline);
};
