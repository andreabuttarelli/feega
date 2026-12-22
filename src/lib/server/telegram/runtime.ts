import { env } from '$env/dynamic/private';
import type { SocketLike } from '../../../../packages/host-client/src';
import { createBot } from './bot';
import { telegramApi, type BotApi } from './bot-api';
import { hostOpener, type HostOpener } from './host-session';
import { dbLinks, dbTokens, telegramDb } from './links-db';
import type { Links } from './links';
import type { Update } from './router';

export type Live = { api: BotApi; links: Links; hosts: HostOpener };

const NOT_CONFIGURED = 'TELEGRAM_BOT_TOKEN is not set';

export function live(): Live {
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new Error(NOT_CONFIGURED);
  }

  const hosts = hostOpener({
    db: telegramDb,
    open: (target) => new WebSocket(target.url, { headers: target.headers } as never) as unknown as SocketLike,
    fetcher: (url, init) => fetch(url, init),
    now: () => new Date()
  });

  return { api: telegramApi(env.TELEGRAM_BOT_TOKEN), links: dbLinks(), hosts };
}

export async function handleUpdate(update: Update): Promise<void> {
  await createBot({ ...live(), tokens: dbTokens(), now: () => new Date() })(update);
}
