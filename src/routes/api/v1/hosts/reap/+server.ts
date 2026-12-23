import type { RequestHandler } from './$types';
import { reapHostsHandler } from '$lib/server/cloud/host-reaper';
import { sweepDb, sweepOrphanPictures } from '$lib/server/project-pictures/sweep';

const OK = 200;

export const GET: RequestHandler = async ({ request }) => {
  const reaped = await reapHostsHandler(request);
  if (reaped.status === OK) {
    await sweepOrphanPictures(sweepDb());
  }

  return reaped;
};
