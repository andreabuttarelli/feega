import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { pollDevice } from '$lib/server/cli-device';
import { dbDeviceStore } from '$lib/server/cli-device-db';

enum Http {
  Ok = 200,
  Pending = 202,
  BadRequest = 400,
  Gone = 410,
  ServerError = 500
}

const MS_PER_SECOND = 1000;

export const POST: RequestHandler = async ({ request }) => {
  const secret = env.RELAY_SIGNING_SECRET;
  if (!secret) {
    return json({ error: 'not_configured' }, { status: Http.ServerError });
  }

  const body = (await request.json().catch(() => null)) as { device_code?: unknown } | null;
  if (typeof body?.device_code !== 'string' || !body.device_code) {
    return json({ error: 'invalid' }, { status: Http.BadRequest });
  }

  const polled = await pollDevice(dbDeviceStore, { deviceCode: body.device_code, secret, now: Math.floor(Date.now() / MS_PER_SECOND) });
  if (polled.status === 'approved') {
    return json(polled.session, { status: Http.Ok });
  }

  const status = { pending: Http.Pending, expired: Http.Gone, invalid: Http.BadRequest }[polled.status];

  return json({ error: polled.status }, { status });
};
