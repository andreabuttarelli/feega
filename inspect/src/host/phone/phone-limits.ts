import { isAbsolute, normalize, relative, resolve, sep } from 'node:path';

export type PhoneScope = { root: string; ownsChat: (id: string) => boolean };

type Wire = { kind?: unknown; [field: string]: unknown };

export const VIA_PHONE = 'phone';

const PARENT = '..';
const MAX_TEXT = 100_000;
const MAX_CONTEXT = 20_000;
const MAX_TITLE = 200;
const MAX_FILES = 10;
const MAX_QUERY = 100;
const MAX_ID = 200;
const SESSION_SOURCES = ['claude-code', 'codex'];
const SAFE_ID = /^[\w.:-]+$/;

const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

const ownedChat = (message: Wire, scope: PhoneScope, needed: boolean): boolean =>
  message.chat === undefined ? !needed : typeof message.chat === 'string' && scope.ownsChat(message.chat);

const insideProject = (root: string, path: string): boolean => {
  if (normalize(path).split(sep).includes(PARENT) || path.split('/').includes(PARENT)) {
    return false;
  }

  const inside = relative(root, resolve(root, path));

  return inside !== PARENT && !inside.startsWith(`${PARENT}${sep}`) && !isAbsolute(inside);
};

const projectFiles = (files: unknown, root: string): boolean =>
  files === undefined ||
  (Array.isArray(files) &&
    files.length <= MAX_FILES &&
    files.every((file) => typeof file?.name === 'string' && typeof file?.path === 'string' && !('data' in file) && insideProject(root, file.path)));

const LIMITS: Record<string, (message: Wire, scope: PhoneScope) => boolean> = {
  'ai-open': (message, scope) => ownedChat(message, scope, false),
  'ai-cancel': (message, scope) => ownedChat(message, scope, false),
  'ai-retry': (message, scope) => ownedChat(message, scope, false),
  'ai-answer': (message, scope) => ownedChat(message, scope, false),
  'ai-queue-remove': (message, scope) => ownedChat(message, scope, false),
  'ai-queue-edit': (message, scope) => text(message.text, MAX_TEXT) && ownedChat(message, scope, false),
  'ai-delete': (message, scope) => ownedChat(message, scope, true),
  'ai-rename': (message, scope) => ownedChat(message, scope, true) && text(message.title, MAX_TITLE) && message.title.trim() !== '',
  'ai-send': (message, scope) =>
    text(message.text, MAX_TEXT) &&
    (message.context === null || text(message.context, MAX_CONTEXT)) &&
    Array.isArray(message.images) &&
    message.images.length === 0 &&
    ownedChat(message, scope, false) &&
    projectFiles(message.files, scope.root),
  boards: (message) => (message.ask as Wire | undefined)?.op === 'list',
  'import-session': (message) => SESSION_SOURCES.includes(String(message.source)) && text(message.id, MAX_ID) && SAFE_ID.test(message.id),
  'files-find': (message) => text(message.query, MAX_QUERY)
};

export const phoneLimit = (message: Wire, scope: PhoneScope): string | null => {
  const holds = LIMITS[String(message.kind)];

  return !holds || holds(message, scope) ? null : `${String(message.kind)} outside what a phone may do`;
};

export const cameFromPhone = (message: object): boolean => (message as Wire).via === VIA_PHONE;
