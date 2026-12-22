import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { Access, protectedPath } from '../../../../packages/share-protocol/src/file-path';
import { VIA_PHONE } from './phone-standing';

export type PhoneScope = { root: string; ownsChat: (id: string) => boolean; sees: (id: string) => Promise<boolean> };

type Wire = { kind?: unknown; [field: string]: unknown };

const PARENT = '..';
const CHAT_KINDS = ['ai-open', 'ai-cancel', 'ai-retry', 'ai-answer', 'ai-queue-remove', 'ai-queue-edit', 'ai-send', 'ai-delete', 'ai-rename'];
const CHAT_REQUIRED = ['ai-delete', 'ai-rename'];
const VIEWING_KIND = 'viewing';
const CARD_KINDS = ['proposal-accept', 'proposal-discard', 'agent-run-approve', 'agent-run-reject', 'proposal-pictures'];

export const cameFromPhone = (message: object): boolean => (message as Wire).via === VIA_PHONE;

const inside = (root: string, path: string): boolean => {
  const way = relative(root, path);

  return way !== PARENT && !way.startsWith(`${PARENT}${sep}`) && !isAbsolute(way);
};

const realInside = async (root: string, file: string): Promise<boolean> => {
  const [realRoot, realFile] = await Promise.all([realpath(root), realpath(resolve(root, file))]).catch(() => [null, null]);
  if (realRoot === null || realFile === null || !inside(realRoot, realFile)) {
    return false;
  }

  return !protectedPath(relative(realRoot, realFile), Access.Read);
};

const ownsViewedChats = (message: Wire, scope: PhoneScope): boolean => Array.isArray(message.chats) && message.chats.every((chat) => typeof chat === 'string' && scope.ownsChat(chat));

const ownsChosenChat = (message: Wire, scope: PhoneScope): boolean => {
  const kind = String(message.kind);
  if (kind === VIEWING_KIND) {
    return ownsViewedChats(message, scope);
  }

  if (!CHAT_KINDS.includes(kind)) {
    return true;
  }

  return message.chat === undefined ? !CHAT_REQUIRED.includes(kind) : typeof message.chat === 'string' && scope.ownsChat(message.chat);
};

const filesStayInside = async (message: Wire, root: string): Promise<boolean> => {
  const files = Array.isArray(message.files) ? (message.files as { path: string }[]) : [];
  const checks = await Promise.all(files.map((file) => realInside(root, file.path)));

  return checks.every(Boolean);
};

const seesChosenCard = async (message: Wire, scope: PhoneScope): Promise<boolean> => {
  if (!CARD_KINDS.includes(String(message.kind))) {
    return true;
  }

  return typeof message.id === 'string' && (await scope.sees(message.id));
};

export async function phoneScopeLimit(message: Wire, scope: PhoneScope): Promise<string | null> {
  const outside = !ownsChosenChat(message, scope) || !(await seesChosenCard(message, scope)) || !(await filesStayInside(message, scope.root));

  return outside ? `${String(message.kind)} outside what a phone may do` : null;
}
