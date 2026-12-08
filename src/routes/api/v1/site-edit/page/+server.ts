import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openSite } from '$lib/server/site-edit/access';
import { readFields } from '$lib/server/site-edit/handlers';

export const GET: RequestHandler = async ({ request, url }) => {
  const { studio, error } = await openSite(request, url.searchParams.get('origin'));
  if (error) {
    return error;
  }
  const reply = await readFields(studio.hub, studio.site, url.searchParams.get('route') ?? '/');

  return json(reply.body, { status: reply.status });
};
