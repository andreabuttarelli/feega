import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { Access, protectedPath } from '../../../../packages/share-protocol/src/file-path';
import { VIA_PHONE } from './phone-standing';

export type PhoneScope = { root: string; ownsChat: (id: string) => boolean | Promise<boolean>; sees: (id: string) => Promise<boolean>; decided: (id: string) => Promise<boolean>; names: (chat: string, path: string) => boolean | Promise<boolean>; offers: (agent: string, slug: string | null) => Promise<boolean> };

type Wire = { kind?: unknown; [field: string]: unknown };

const PARENT = '..';
const NAMED_KINDS = ['phone-file', 'phone-show'];
const CHAT_KINDS = ['ai-open', 'ai-cancel', 'ai-retry', 'ai-answer', 'ai-queue-remove', 'ai-queue-edit', 'ai-send', 'ai-delete', 'ai-rename', 'ai-switch', 'feego-face-set'];
const CHAT_REQUIRED = ['ai-delete', 'ai-rename', 'ai-switch', 'feego-face-set'];
const CARD_KINDS = ['proposal-accept', 'proposal-discard', 'agent-run-approve', 'agent-run-reject', 'proposal-pictures'];

const UNDO_KIND = 'proposal-undo';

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

const ownsChosenChat = async (message: Wire, scope: PhoneScope): Promise<boolean> => {
  const kind = String(message.kind);

  if (!CHAT_KINDS.includes(kind)) {
    return true;
  }
  if (message.chat === undefined) {
    return !CHAT_REQUIRED.includes(kind);
  }

  return typeof message.chat === 'string' && (await scope.ownsChat(message.chat));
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

const undoesDecided = async (message: Wire, scope: PhoneScope): Promise<boolean> => {
  if (message.kind !== UNDO_KIND) {
    return true;
  }

  return typeof message.id === 'string' && (await scope.decided(message.id));
};

const offeredAgent = async (message: Wire, scope: PhoneScope): Promise<boolean> => {
  if (message.kind !== 'ai-switch') {
    return true;
  }

  return typeof message.agent === 'string' && (await scope.offers(message.agent, typeof message.slug === 'string' ? message.slug : null));
};

const namedFile = async (message: Wire, scope: PhoneScope): Promise<boolean> => {
  if (!NAMED_KINDS.includes(String(message.kind))) {
    return true;
  }

  return typeof message.chat === 'string' && typeof message.path === 'string' && (await scope.ownsChat(message.chat)) && (await scope.names(message.chat, message.path));
};

export async function phoneScopeLimit(message: Wire, scope: PhoneScope): Promise<string | null> {
  const outside = !(await ownsChosenChat(message, scope)) || !(await namedFile(message, scope)) || !(await seesChosenCard(message, scope)) || !(await undoesDecided(message, scope)) || !(await offeredAgent(message, scope)) || !(await filesStayInside(message, scope.root));

  return outside ? `${String(message.kind)} outside what a phone may do` : null;
}
