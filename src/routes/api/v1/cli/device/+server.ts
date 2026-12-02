import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appOrigin } from '$lib/server/app-url';
import { startDevice } from '$lib/server/cli-device';
import { dbDeviceStore } from '$lib/server/cli-device-db';

const MS_PER_SECOND = 1000;

export const POST: RequestHandler = async ({ url }) => {
  const started = await startDevice(dbDeviceStore, { now: Math.floor(Date.now() / MS_PER_SECOND), origin: appOrigin(url) });

  return json(started);
};
