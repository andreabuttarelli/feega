import { env } from '$env/dynamic/private';
import { HostAction, PROOF_HEADER } from '../../../../../../../packages/share-protocol/src/host-proof';
import { bodyOf } from '$lib/server/cloud/access';
import { provenHost } from '$lib/server/routines/host-routines';
import { notifyUser } from '$lib/server/telegram/agent-notify';
import { telegramApi } from '$lib/server/telegram/bot-api';
import { telegramDb } from '$lib/server/telegram/links-db';
import { dbNotifyStore } from '$lib/server/telegram/notify-db';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, params }) => {
  const db = telegramDb();
  const deps = {
    api: env.TELEGRAM_BOT_TOKEN ? telegramApi(env.TELEGRAM_BOT_TOKEN) : null,
    store: dbNotifyStore(() => db),
    authenticate: (id: string, proof: string) => provenHost(db, id, proof, Date.now(), HostAction.Notify),
    now: Date.now
  };

  return notifyUser(deps, params.id, request.headers.get(PROOF_HEADER) ?? '', await bodyOf(request));
};
