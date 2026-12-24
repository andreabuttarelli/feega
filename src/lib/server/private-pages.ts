import type { Handle } from '@sveltejs/kit';
import { isAppPage } from '$lib/app-pages';

const CACHE = 'cache-control';
const NEVER_KEPT = 'private, no-store';

export const privatePages: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  if (isAppPage(event.url.pathname) && !response.headers.has(CACHE)) {
    response.headers.set(CACHE, NEVER_KEPT);
  }

  return response;
};
