import type { Api } from '../transport/relay';
import { NO_PROJECT } from '../transport/types';
import { projectOfChat } from './chat-id';
import { call } from './open';

const PERSONAL_PATH = '/api/v1/projects/personal';
const OK = 200;

export type Space = { id: string; name: string };

const spaceOf = (id: string): Space => ({ id, name: NO_PROJECT });

export async function openSpace(api: Api): Promise<Space | null> {
  const reply = await call(api, 'POST', PERSONAL_PATH);

  return reply?.status === OK && typeof reply.body.id === 'string' ? spaceOf(reply.body.id) : null;
}

export function spaceOfChat(chat: string, info: { free?: boolean } | null): Space | null {
  const id = info?.free ? projectOfChat(chat) : null;

  return id === null ? null : spaceOf(id);
}
