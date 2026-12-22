import { guardedPath, protectedPath, Access } from '../../../../packages/share-protocol/src/file-path';
import { AgentState } from '../../agents/agent-state';
import { ChatDetail } from '../../chat-detail';
import { SettingKey } from '../../settings';
import { AcpId } from '../ai/acp-agents';
import { ImportSource } from '../import-chat/sources';
import { Policy } from '../ai/permission-policy';

export const VIA_PHONE = 'phone';

export enum PhoneSet {
  Chats = 'chats',
  Editor = 'editor'
}

export type Wire = { kind?: unknown; [field: string]: unknown };

type Said = (message: Wire) => Wire | null;

type Heard = (message: Wire) => Wire;

const PHONE_READS: SettingKey[] = [SettingKey.ChatDetail];

const PHONE_WRITES: Partial<Record<SettingKey, (value: unknown) => boolean>> = {
  [SettingKey.ChatDetail]: (value) => Object.values(ChatDetail).includes(value as ChatDetail)
};

const MAX_TEXT = 100_000;
const MAX_CONTEXT = 20_000;
const MAX_TITLE = 200;
const MAX_FILES = 10;
const MAX_QUERY = 100;
const MAX_ID = 200;
const SAFE_ID = /^[\w.:-]+$/;
const BOARD_READ = 'list';
const MAX_PATH = 500;
const MAX_LINE = 10_000_000;
const PARENT = '..';

const SLUG = /^[a-z0-9-]{1,64}$/;

const TEAM_FIELDS = ['slug', 'name', 'role', 'provider', 'face', 'color', 'state'];

const isText = (value: unknown): value is string => typeof value === 'string';

const isTextOrAbsent = (value: unknown): boolean => value === undefined || isText(value);

const isOneOf = (options: object, value: unknown): boolean => Object.values(options).includes(value);

const isSlug = (value: unknown): boolean => isText(value) && SLUG.test(value);

const pick = (message: Wire, fields: string[]): Wire => Object.fromEntries(fields.filter((field) => field in message).map((field) => [field, message[field]]));

const passing: Said = (message) => message;

const textFields =
  (required: string[], optional: string[] = []): Said =>
  (message) =>
    required.every((field) => isText(message[field])) && optional.every((field) => isTextOrAbsent(message[field])) ? pick(message, ['kind', ...required, ...optional]) : null;

const answer: Said = (message) => (isText(message.id) && (message.optionId === null || isText(message.optionId)) && isTextOrAbsent(message.chat) ? pick(message, ['kind', 'id', 'optionId', 'chat']) : null);

const isShort = (value: unknown, max: number): value is string => isText(value) && value.length <= max;

const projectFile = (file: unknown): Wire | null => {
  const named = file as Wire | null;
  if (typeof named !== 'object' || named === null || !isText(named.name) || !isText(named.path) || 'data' in named) {
    return null;
  }

  const guarded = guardedPath(named.path, Access.Read);

  return guarded.ok ? { name: named.name, path: guarded.path } : null;
};

const projectFiles = (files: unknown): Wire[] | null => {
  if (!Array.isArray(files) || files.length > MAX_FILES) {
    return null;
  }

  const kept = files.map(projectFile);

  return kept.every((file) => file !== null) ? (kept as Wire[]) : null;
};

const namesFile = (path: unknown): path is string => isShort(path, MAX_PATH) && path !== '' && !path.includes('\0') && !path.split(/[\\/]/).includes(PARENT) && !protectedPath(path, Access.Read);

const isLine = (value: unknown): boolean => value === undefined || (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_LINE);

const phoneFile: Said = (message) =>
  isShort(message.chat, MAX_ID) && isShort(message.rid, MAX_ID) && SAFE_ID.test(message.rid) && namesFile(message.path) && isLine(message.line) ? pick(message, ['kind', 'chat', 'path', 'line', 'rid']) : null;

const phoneShow: Said = (message) => (isShort(message.chat, MAX_ID) && namesFile(message.path) ? pick(message, ['kind', 'chat', 'path', 'line']) : null);

const send: Said = (message) => {
  const named = (field: string, ok: (value: unknown) => boolean) => message[field] === undefined || ok(message[field]);
  const contextFits = message.context === undefined || message.context === null || isShort(message.context, MAX_CONTEXT);
  const noImages = message.images === undefined || (Array.isArray(message.images) && message.images.length === 0);

  if (!isShort(message.text, MAX_TEXT) || !contextFits || !noImages || !isTextOrAbsent(message.chat) || !named('run', (value) => isOneOf(AcpId, value)) || !named('slug', isSlug)) {
    return null;
  }

  const kept = pick(message, ['kind', 'text', 'context', 'images', 'chat', 'run', 'slug']);
  if (message.files === undefined) {
    return kept;
  }

  const files = projectFiles(message.files);

  return files ? { ...kept, files } : null;
};

const queueEdit: Said = (message) => (isShort(message.text, MAX_TEXT) && isText(message.id) && isTextOrAbsent(message.chat) ? pick(message, ['kind', 'id', 'text', 'chat']) : null);

const rename: Said = (message) => (isText(message.chat) && isShort(message.title, MAX_TITLE) && message.title.trim() !== '' ? pick(message, ['kind', 'chat', 'title']) : null);

const find: Said = (message) => (isShort(message.query, MAX_QUERY) && isTextOrAbsent(message.request) ? pick(message, ['kind', 'query', 'request']) : null);

const boardList: Said = (message) => ((message.ask as Wire | undefined)?.op === BOARD_READ && typeof message.id === 'number' ? { kind: message.kind, id: message.id, ask: { op: BOARD_READ } } : null);

const importSession: Said = (message) =>
  isOneOf(ImportSource, message.source) && isShort(message.id, MAX_ID) && SAFE_ID.test(message.id) && (message.picked === null || isOneOf(AcpId, message.picked)) && isTextOrAbsent(message.request) ? pick(message, ['kind', 'source', 'id', 'picked', 'request']) : null;

const setting: Said = (message) => {
  const accepts = isText(message.key) ? PHONE_WRITES[message.key as SettingKey] : undefined;

  return accepts?.(message.value) ? pick(message, ['kind', 'key', 'value']) : null;
};

const cardId: Said = (message) => (isShort(message.id, MAX_ID) && SAFE_ID.test(message.id) ? pick(message, ['kind', 'id']) : null);

const policy: Said = (message) => (isOneOf(Policy, message.policy) ? pick(message, ['kind', 'policy']) : null);

const agentState: Said = (message) => (isSlug(message.slug) && isOneOf(AgentState, message.state) ? pick(message, ['kind', 'slug', 'state']) : null);

const SAYS: Record<PhoneSet, Record<string, Said>> = {
  [PhoneSet.Chats]: {
    'ai-list': passing,
    'ai-start': textFields(['agent'], ['slug', 'request']),
    'ai-open': textFields(['chat'], ['request']),
    'ai-send': send,
    'ai-cancel': textFields([], ['chat']),
    'ai-queue-edit': queueEdit,
    'ai-rename': rename,
    'ai-delete': textFields(['chat']),
    'files-find': find,
    boards: boardList,
    'import-list': passing,
    'import-session': importSession,
    'ai-queue-remove': textFields(['id'], ['chat']),
    'ai-answer': answer,
    'proposals-list': passing,
    'proposal-accept': cardId,
    'proposal-discard': cardId,
    'agent-run-approve': cardId,
    'agent-run-reject': cardId,
    'proposal-pictures': cardId,
    'phone-file': phoneFile,
    'phone-show': phoneShow,
    'ai-retry': textFields([], ['chat']),
    'ai-mode': textFields(['id'], ['chat']),
    'ai-config': textFields(['id', 'value'], ['chat']),
    'ai-policy': policy,
    'ai-upgrade-switch': textFields([], ['chat']),
    'agent-defs-list': passing,
    'agent-state-set': agentState,
    setting,
    'settings-ask': passing
  },
  [PhoneSet.Editor]: {}
};

const whole: Heard = (message) => message;

const readable: Heard = (message) => {
  const values = typeof message.values === 'object' && message.values !== null ? (message.values as Wire) : {};

  return { kind: message.kind, values: Object.fromEntries(PHONE_READS.filter((key) => key in values).map((key) => [key, values[key]])) };
};

const team: Heard = (message) => ({ kind: message.kind, agents: (Array.isArray(message.agents) ? message.agents : []).map((agent: Wire) => pick(agent, TEAM_FIELDS)) });

const HEARS: Record<PhoneSet, Record<string, Heard>> = {
  [PhoneSet.Chats]: {
    'ai-chats': whole,
    'ai-chat': whole,
    'ai-event': whole,
    'ai-state': whole,
    'ai-queue': whole,
    subagents: whole,
    'files-found': whole,
    'boards-reply': whole,
    'import-sessions': whole,
    'import-result': whole,
    'message-refused': whole,
    'ai-agents': whole,
    'ai-policy': whole,
    'ai-upgrade': whole,
    'agent-defs': team,
    proposals: whole,
    'proposal-picture': whole,
    'phone-file-data': whole,
    'agent-runs': whole,
    settings: readable
  },
  [PhoneSet.Editor]: {}
};

export const GRANTED: PhoneSet[] = [PhoneSet.Chats];

const ruleOf = <Rule>(table: Record<PhoneSet, Record<string, Rule>>, kind: unknown): Rule | undefined => {
  if (!isText(kind)) {
    return undefined;
  }

  const set = GRANTED.find((each) => Object.hasOwn(table[each], kind));

  return set && table[set][kind];
};

export const phoneMaySay = (kind: unknown): boolean => ruleOf(SAYS, kind) !== undefined;

export const phoneMayHear = (kind: unknown): boolean => ruleOf(HEARS, kind) !== undefined;

export const phoneSays = (message: Wire): Wire | null => ruleOf(SAYS, message.kind)?.(message) ?? null;

export const phoneHears = (text: string): string | null => {
  try {
    const message = JSON.parse(text) as Wire;
    const rule = ruleOf(HEARS, message.kind);

    if (!rule) {
      return null;
    }

    return rule === whole ? text : JSON.stringify(rule(message));
  } catch {
    return null;
  }
};
