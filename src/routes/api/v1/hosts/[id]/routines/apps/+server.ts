import { json } from '@sveltejs/kit';
import { PROOF_HEADER } from '../../../../../../../../packages/share-protocol/src/host-proof';
import { Http, bodyOf, reject } from '$lib/server/cloud/access';
import { appDb, appStoreOf } from '$lib/server/app-events/app-db';
import { applyApps } from '$lib/server/app-events/host-apps';
import { eventsAvailable, triggerPort } from '$lib/server/app-events/instance';
import { provenHost } from '$lib/server/routines/host-routines';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, params }) => {
  if (!eventsAvailable()) {
    return reject('app_events_not_configured', Http.Unavailable);
  }

  const db = appDb();
  const host = await provenHost(db, params.id, request.headers.get(PROOF_HEADER) ?? '', Date.now());
  if (host instanceof Response) {
    return host;
  }

  const applied = await applyApps({ store: appStoreOf(db), port: triggerPort() }, { id: host.id, orgId: host.org_id }, (await bodyOf(request)).routines);

  return applied.ok ? json({ skipped: applied.skipped, pending: applied.pending }) : reject(applied.error, Http.BadRequest);
};
