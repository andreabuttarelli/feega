import { authenticate } from '$lib/server/cli-auth';
import { deviceStore } from '$lib/server/push/devices';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = async ({ request, params }) => {
  const { supabase, user, error } = await authenticate(request);
  if (error) {
    return error;
  }

  return deviceStore(() => supabase, Date.now).viewing(user.id, params.id, await request.json().catch(() => null));
};
