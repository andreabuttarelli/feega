import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bodyOf, openSite } from '$lib/server/site-edit/access';
import { deleteEntry, getEntry, putEntry } from '$lib/server/site-edit/entry-handlers';

export const GET: RequestHandler = async ({ request, url }) => {
  const { studio, error } = await openSite(request, url.searchParams.get('origin'));
  if (error) {
    return error;
  }
  const out = await getEntry(studio, url.searchParams.get('path'));

  return json(out.body, { status: out.status });
};

export const PUT: RequestHandler = async ({ request }) => {
  const body = await bodyOf(request);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const out = await putEntry(studio, body);

  return json(out.body, { status: out.status });
};

export const DELETE: RequestHandler = async ({ request }) => {
  const body = await bodyOf(request);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const out = await deleteEntry(studio, body);

  return json(out.body, { status: out.status });
};
