import type { RequestHandler } from './$types';
import { relaySecret } from '$lib/server/cloud/relay-key';
import { snapshotFile, SNAPSHOT_CSP } from '$lib/server/cloud/snapshot';
import { keyedPath, snapshotKeyValid } from '$lib/server/cloud/snapshot-key';
import { visitorDb, visitorSession } from '$lib/server/cloud/visitor-db';

const UNAUTHORIZED = 401;
const NOT_FOUND = 404;

type Event = Parameters<RequestHandler>[0];

async function mayRead({ params, locals: { safeGetSession, db } }: Event, key: string | null): Promise<boolean> {
  if (key) {
    const secret = relaySecret();

    return secret !== null && snapshotKeyValid(params.id, key, secret, new Date());
  }

  const { user } = await safeGetSession();
  const client = user ? await db() : null;

  return Boolean(user && client && (await visitorSession(visitorDb(), params.id, user.id)));
}

export const GET: RequestHandler = async (event) => {
  const { key, file: requested } = keyedPath(event.params.path);
  if (!(await mayRead(event, key))) {
    return new Response('Unauthorized', { status: UNAUTHORIZED });
  }

  const file = await snapshotFile(visitorDb(), event.params.id, requested);
  if (!file) {
    return new Response('Not found', { status: NOT_FOUND });
  }

  return new Response(file.body as BodyInit, {
    headers: {
      'content-type': file.contentType,
      'content-security-policy': SNAPSHOT_CSP,
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=300'
    }
  });
};
