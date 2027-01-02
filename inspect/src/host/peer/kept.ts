import { statSync } from 'node:fs';
import { join } from 'node:path';
import { workOf } from '../../webview/home/work-memory';
import type { ChatRecord } from '../ai/ai-chat';
import { storedAt } from '../node-platform';
import { Stored } from '../platform';
import { stateDirFor } from '../state-dir';

const STATE_FILE = 'state.json';
const read = new Map<string, { stamp: string; chats: ChatRecord[] | null }>();

const stampOf = (path: string): string => {
  try {
    const { mtimeMs, size } = statSync(path);

    return `${mtimeMs}:${size}`;
  } catch {
    return '';
  }
};

const storedChats = (root: string, env: NodeJS.ProcessEnv): ChatRecord[] | null => {
  const path = join(stateDirFor(root, env), STATE_FILE);
  const stamp = stampOf(path);
  const known = read.get(path);
  if (known?.stamp === stamp) {
    return known.chats;
  }
  const stored = storedAt(root, env)[Stored.AiChats];
  const chats = Array.isArray(stored) ? (stored as ChatRecord[]) : null;
  read.set(path, { stamp, chats });

  return chats;
};

const chatsAt = (root: string, env: NodeJS.ProcessEnv): ChatRecord[] => storedChats(root, env) ?? [];

export const keptChats = (root: string, env: NodeJS.ProcessEnv = process.env): Set<string> | null => {
  const { XDG_CACHE_HOME: _desktop, ...terminal } = env;
  const stored = [env, terminal].map((each) => storedChats(root, each)).filter((chats) => chats !== null);

  return stored.length ? new Set(stored.flat().map((record) => record.id)) : null;
};

export const usedAgents = (root: string, env: NodeJS.ProcessEnv = process.env): string[] =>
  chatsAt(root, env)
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
    .map((record) => record.agent);

export const keptMid = (root: string, chat: string, mid: string, env: NodeJS.ProcessEnv = process.env): boolean =>
  chatsAt(root, env)
    .find((record) => record.id === chat)
    ?.items.some((item) => (item as { mids?: string[] }).mids?.includes(mid)) ?? false;

export const working = (root: string, env: NodeJS.ProcessEnv = process.env): boolean => chatsAt(root, env).some((record) => record.working === true);

export function keptScene(root: string, env: NodeJS.ProcessEnv): string[] {
  const work = workOf(storedAt(root, env)[Stored.Work]);
  const beside = work?.panels?.panels.map((panel) => panel.chat) ?? [];

  return [...new Set([...(work?.chat ? [work.chat] : []), ...beside])];
}
