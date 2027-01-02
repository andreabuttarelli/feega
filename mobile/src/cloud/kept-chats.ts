import type { Api } from '../transport/relay';
import { ownChatOf, projectChatId, projectOfChat } from './chat-id';
import { call } from './open';

export const KEPT_PREFIX = 'kept-';
const CLOUD_CHATS_PATH = '/api/v1/cloud-chats';
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const NOT_OFFERED = 'not_offered';
const REPLY_SUFFIX = ':a';
const UUID_BYTES = 16;

export enum KeptStatus {
  Ok = 'ok',
  NotOffered = 'not-offered',
  NotFound = 'not-found',
  Failed = 'failed'
}

export type KeptReply<T> =
  | { status: KeptStatus.Ok; data: T }
  | { status: KeptStatus.NotOffered }
  | { status: KeptStatus.NotFound }
  | { status: KeptStatus.Failed };

export type KeptRole = 'user' | 'assistant';

export type KeptPicture = {
  id: string;
  mimeType: string;
};

export type KeptTurnInput = {
  mid: string;
  role: KeptRole;
  text: string;
  pictures?: string[];
};

export type KeptTurn = {
  mid: string;
  role: KeptRole;
  text: string;
  pictures?: KeptPicture[];
  createdAt: string;
  moved: boolean;
};

export type KeptChatRow = {
  id: string;
  title: string;
  agentName: string | null;
  machineChat: string | null;
  updatedAt: string;
  pending: number;
};

export type KeptChatMeta = {
  id: string;
  projectId: string;
  agentName: string | null;
  machineChat: string | null;
  createdAt: string;
  updatedAt: string;
};

export type KeptChatDetail = {
  chat: KeptChatMeta;
  turns: KeptTurn[];
  pictures?: boolean;
};

export type PutKeptInput = {
  project: string;
  agentName?: string | null;
  machineChat?: string | null;
  turns: KeptTurnInput[];
};

export const keptChatId = (project: string, uuid: string): string => projectChatId(project, `${KEPT_PREFIX}${uuid}`);

export const isKeptChat = (chat: string): boolean => projectOfChat(chat) !== null && ownChatOf(chat).startsWith(KEPT_PREFIX);

export const keptUuidOf = (chat: string): string | null => {
  if (!isKeptChat(chat)) {
    return null;
  }

  return ownChatOf(chat).slice(KEPT_PREFIX.length);
};

export const replyMidOf = (mid: string): string => `${mid}${REPLY_SUFFIX}`;

export function newKeptUuid(): string {
  const bytes = new Uint8Array(UUID_BYTES);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < UUID_BYTES; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function failOf(reply: { status: number; body: Record<string, unknown> } | null): KeptReply<never> {
  if (!reply) {
    return { status: KeptStatus.Failed };
  }

  if (reply.status === HTTP_NOT_FOUND && reply.body.error === NOT_OFFERED) {
    return { status: KeptStatus.NotOffered };
  }

  if (reply.status === HTTP_NOT_FOUND) {
    return { status: KeptStatus.NotFound };
  }

  return { status: KeptStatus.Failed };
}

export async function listKept(api: Api, project: string): Promise<KeptReply<KeptChatRow[]>> {
  const reply = await call(api, 'GET', `${CLOUD_CHATS_PATH}?project=${encodeURIComponent(project)}`);
  if (!reply || reply.status !== HTTP_OK || !Array.isArray(reply.body.chats)) {
    return failOf(reply);
  }

  return { status: KeptStatus.Ok, data: reply.body.chats as KeptChatRow[] };
}

export async function getKept(api: Api, uuid: string): Promise<KeptReply<KeptChatDetail>> {
  const reply = await call(api, 'GET', `${CLOUD_CHATS_PATH}/${encodeURIComponent(uuid)}`);
  if (!reply || reply.status !== HTTP_OK || !reply.body.chat || !Array.isArray(reply.body.turns)) {
    return failOf(reply);
  }

  return { status: KeptStatus.Ok, data: { chat: reply.body.chat as KeptChatMeta, turns: reply.body.turns as KeptTurn[], ...(typeof reply.body.pictures === 'boolean' && { pictures: reply.body.pictures }) } };
}

export async function putKept(api: Api, uuid: string, input: PutKeptInput): Promise<KeptReply<{ id: string; updatedAt: string }>> {
  const body: Record<string, unknown> = {
    project: input.project,
    turns: input.turns,
    ...(input.agentName !== undefined && { agentName: input.agentName }),
    ...(input.machineChat !== undefined && { machineChat: input.machineChat })
  };
  const reply = await call(api, 'PUT', `${CLOUD_CHATS_PATH}/${encodeURIComponent(uuid)}`, body);
  if (!reply || reply.status !== HTTP_OK || typeof reply.body.id !== 'string' || typeof reply.body.updatedAt !== 'string') {
    return failOf(reply);
  }

  return { status: KeptStatus.Ok, data: { id: reply.body.id, updatedAt: reply.body.updatedAt } };
}

export async function markKeptMoved(api: Api, uuid: string, machineChat: string, mids: string[]): Promise<KeptReply<{ ok: true }>> {
  const reply = await call(api, 'POST', `${CLOUD_CHATS_PATH}/${encodeURIComponent(uuid)}/moved`, { machineChat, mids });
  if (!reply || reply.status !== HTTP_OK) {
    return failOf(reply);
  }

  return { status: KeptStatus.Ok, data: { ok: true } };
}

export async function deleteKept(api: Api, uuid: string): Promise<KeptReply<{ ok: true }>> {
  const reply = await call(api, 'DELETE', `${CLOUD_CHATS_PATH}/${encodeURIComponent(uuid)}`);
  if (!reply || reply.status !== HTTP_OK) {
    return failOf(reply);
  }

  return { status: KeptStatus.Ok, data: { ok: true } };
}
