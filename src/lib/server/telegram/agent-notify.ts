import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { Http, reject } from '../cloud/access';
import type { HostRow } from '../cloud/host-registry';
import type { BotApi } from './bot-api';
import { callbackData, Intent } from './router';

export const NOTIFY_LIMIT_PER_HOUR = 10;
export const NOTIFY_MAX_CHARS = 1000;

const HOUR_MS = 60 * 60 * 1000;
const LABEL_MAX_CHARS = 40;
const OPEN_CHAT = 'open chat';
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f]/g;
const LABEL_BREAKERS = /[\[\]\u0000-\u001f\u007f]+/g;

export enum NotifyOutcome {
  Sent = 'sent',
  NotConnected = 'not_connected',
  Limited = 'limited'
}

export type SendRow = { orgId: string; hostId: string; project: string; agent: string; chars: number; sentAt: number };

export interface NotifyStore {
  linkOf(orgId: string, userId: string): Promise<{ chatId: number } | null>;
  sentSince(hostId: string, project: string, agent: string, sinceMs: number): Promise<number>;
  record(row: SendRow): Promise<void>;
}

export type NotifyDeps = { api: BotApi | null; store: NotifyStore; authenticate: (id: string, proof: string) => Promise<HostRow | Response>; now: () => number };

const Body = z.object({
  text: z
    .string()
    .transform((text) => text.replace(CONTROL, '').trim())
    .pipe(z.string().min(1).max(NOTIFY_MAX_CHARS)),
  agent: z.string().min(1),
  project: z.string().min(1),
  chat: z.string().min(1).optional()
});

const labelOf = (value: string): string => value.replace(LABEL_BREAKERS, ' ').replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX_CHARS);

const outcome = (value: NotifyOutcome, status: Http = Http.Ok): Response => json({ outcome: value }, { status });

export async function notifyUser({ api, store, authenticate, now }: NotifyDeps, hostId: string, proof: string, raw: unknown): Promise<Response> {
  const host = await authenticate(hostId, proof);
  if (host instanceof Response) {
    return host;
  }

  const body = Body.safeParse(raw);
  if (!body.success) {
    return reject('invalid_message', Http.BadRequest);
  }
  if (!api) {
    return reject('telegram_not_configured', Http.Unavailable);
  }

  const link = await store.linkOf(host.org_id, host.owner_user_id);
  if (!link) {
    return outcome(NotifyOutcome.NotConnected);
  }

  const { text, chat } = body.data;
  const agent = labelOf(body.data.agent);
  const project = labelOf(body.data.project);
  const at = now();
  if ((await store.sentSince(host.id, project, agent, at - HOUR_MS)) >= NOTIFY_LIMIT_PER_HOUR) {
    return outcome(NotifyOutcome.Limited, Http.TooManyRequests);
  }

  await store.record({ orgId: host.org_id, hostId: host.id, project, agent, chars: text.length, sentAt: at });
  await api.send(link.chatId, `[${agent} · ${project}] ${text}`, chat ? [[{ text: OPEN_CHAT, data: callbackData(Intent.PickChat, chat) }]] : undefined);

  return outcome(NotifyOutcome.Sent);
}
