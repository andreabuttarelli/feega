import { guardedPath, protectedPath, Access } from '../../../../packages/share-protocol/src/file-path';
import { Decision } from '../../../../packages/swipe-model/src';
import { InboxMark } from '../../messages';
import { AgentState } from '../../agents/agent-state';
import { ChatDetail } from '../../chat-detail';
import { SettingKey } from '../../settings';
import { NEVER_AGAIN_MAX_CHARS, NeverWhere } from '../../never-again/never-again';
import { AcpId } from '../ai/acp-agents';
import { ImportSource } from '../import-chat/sources';
import { Policy } from '../ai/permission-policy';
import { isPictureType, vettedPictures } from './phone-pictures';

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
const MAX_ADOPT_ITEMS = 40;
const MAX_ADOPT_TEXT = 200_000;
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

const CHECKPOINT = /^refs\/feega\/checkpoints\/[\w-]{1,100}$/;
const CHECKPOINT_FIELDS = ['ref', 'title', 'line', 'reason', 'at'];
const MAX_COMMENT = 4000;
const MAX_SELECTOR = 2000;
const COMMENT_FIELDS = ['id', 'authorName', 'body', 'selector', 'sourceFile', 'sourceLine', 'sourceCol', 'parentId', 'createdAt', 'resolvedAt'];
const REPLY_FIELDS = ['body', 'parentId', 'selector', 'sourceFile', 'sourceLine', 'sourceCol'];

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
  const pictures = vettedPictures(message.images);
  const goesToChat = pictures === null || pictures.length === 0 || (isShort(message.chat, MAX_ID) && SAFE_ID.test(message.chat));

  if (!isShort(message.text, MAX_TEXT) || !contextFits || !pictures || !goesToChat || !isTextOrAbsent(message.chat) || !named('run', (value) => isOneOf(AcpId, value)) || !named('slug', isSlug)) {
    return null;
  }

  const kept = { ...pick(message, ['kind', 'text', 'context', 'images', 'chat', 'run', 'slug']), ...(message.images === undefined ? {} : { images: pictures }) };
  if (message.files === undefined) {
    return kept;
  }

  const files = projectFiles(message.files);

  return files ? { ...kept, files } : null;
};

const isId = (value: unknown): value is string => isShort(value, MAX_ID) && SAFE_ID.test(value);

const named: Said = (message) => {
  const kept = send(message);

  return kept && isId(message.mid) ? { ...kept, mid: message.mid } : kept;
};

const heldBy = (have: unknown): { have?: Wire } => {
  const held = have as Wire | null | undefined;

  return typeof held === 'object' && held !== null && isId(held.epoch) && Number.isInteger(held.seq) ? { have: pick(held, ['epoch', 'seq']) } : {};
};

const openChat: Said = (message) => {
  const kept = textFields(['chat'], ['request'])(message);

  return kept && { ...kept, ...heldBy(message.have) };
};

const switchAgent: Said = (message) => (isShort(message.chat, MAX_ID) && isOneOf(AcpId, message.agent) && (message.slug === undefined || isSlug(message.slug)) ? pick(message, ['kind', 'chat', 'agent', 'slug']) : null);

const HASH = /^[0-9a-f]{64}$/;
const MAX_IMAGE_DATA_CHARS = 700_000;

const imageGet: Said = (message) => {
  const image = message.image as Wire | null;
  const known = typeof image === 'object' && image !== null && isText(image.hash) && HASH.test(image.hash) && isText(image.mimeType) && isPictureType(image.mimeType);

  return known ? { kind: message.kind, image: { hash: image.hash, mimeType: image.mimeType } } : null;
};

const archive: Said = (message) => (isId(message.chat) && typeof message.archived === 'boolean' ? pick(message, ['kind', 'chat', 'archived']) : null);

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

const NOTE_ID = /^note:[\w-]{1,100}$/;
const MAX_REPLY = 4000;

const isNote = (value: unknown): value is string => isText(value) && NOTE_ID.test(value);

const noteCard = (message: Wire): Wire | null => {
  const card = message.card as Wire | null | undefined;

  return isNote(card?.id) && isId(message.rid) ? { kind: message.kind, rid: message.rid, card: { id: card.id, members: [card.id] } } : null;
};

const noteReply: Said = (message) => {
  const kept = noteCard(message);

  return kept && isShort(message.text, MAX_REPLY) && message.text.trim() !== '' ? { ...kept, text: message.text } : null;
};

const noteDismiss: Said = (message) => {
  const kept = noteCard(message);

  return kept && message.decision === Decision.No ? { ...kept, decision: Decision.No } : null;
};

const SHOWN_IDS = /^(note|proposal|run):[\w-]+$/;

const MAX_MARKED = 50;

const isShown = (value: unknown): value is string => isText(value) && SHOWN_IDS.test(value);

const inboxMark: Said = ({ kind, ids, mark }) =>
  Array.isArray(ids) && ids.length > 0 && ids.length <= MAX_MARKED && ids.every(isShown) && Object.values(InboxMark).includes(mark as InboxMark) ? { kind, ids, mark } : null;

const checkpointRef: Said = (message) => (isText(message.ref) && CHECKPOINT.test(message.ref) ? pick(message, ['kind', 'ref']) : null);

const commentReply: Said = (message) => {
  const draft = message.draft as Wire | null | undefined;
  if (typeof draft !== 'object' || draft === null) {
    return null;
  }

  const says = isShort(draft.body, MAX_COMMENT) && draft.body.trim() !== '' && isShort(draft.parentId, MAX_ID) && SAFE_ID.test(draft.parentId);
  const placed = isShort(draft.selector, MAX_SELECTOR) && isShort(draft.sourceFile, MAX_PATH) && Number.isInteger(draft.sourceLine) && Number.isInteger(draft.sourceCol);

  return says && placed ? { kind: message.kind, draft: pick(draft, REPLY_FIELDS) } : null;
};

const neverAdd: Said = (message) => (isShort(message.text, NEVER_AGAIN_MAX_CHARS) && message.text.trim() !== '' ? { kind: message.kind, text: message.text.trim(), where: NeverWhere.Phone } : null);

const policy: Said = (message) => (isOneOf(Policy, message.policy) ? pick(message, ['kind', 'policy']) : null);

const adoptItem = (item: unknown): Wire | null => {
  if (typeof item !== 'object' || item === null) {
    return null;
  }
  const row = item as Wire;
  if (!isShort(row.text, MAX_TEXT)) {
    return null;
  }
  const images = row.images === undefined ? undefined : vettedPictures(row.images);
  if (images === null) {
    return null;
  }
  if (row.role === 'user') {
    return isId(row.mid) ? { role: row.role, text: row.text, mid: row.mid, ...(images?.length && { images }) } : null;
  }

  return row.role === 'agent' && row.images === undefined ? { role: row.role, text: row.text } : null;
};

const aiAdopt: Said = (message) => {
  const items = message.items;
  if (!isOneOf(AcpId, message.agent) || !isShort(message.request, MAX_ID) || !Array.isArray(items) || items.length < 1 || items.length > MAX_ADOPT_ITEMS) {
    return null;
  }
  if (message.chat !== undefined && !isId(message.chat)) {
    return null;
  }
  const kept = items.map(adoptItem);
  if (kept.some((item) => item === null)) {
    return null;
  }
  const rows = kept as Wire[];
  if (rows[0].role !== 'user' || rows.reduce((sum, item) => sum + String(item.text).length, 0) > MAX_ADOPT_TEXT) {
    return null;
  }

  return { kind: message.kind, agent: message.agent, request: message.request, items: rows, ...(message.chat !== undefined && { chat: message.chat }) };
};

const agentState: Said = (message) => (isSlug(message.slug) && isOneOf(AgentState, message.state) ? pick(message, ['kind', 'slug', 'state']) : null);

const LOOK_FIELDS = ['shape', 'color', 'face'];
const MAX_LOOK = 40;

const faceSet: Said = (message) => {
  const look = message.look as Wire | null | undefined;
  const whole = typeof look === 'object' && look !== null && LOOK_FIELDS.every((field) => isShort(look[field], MAX_LOOK));

  return isId(message.chat) && whole ? { ...pick(message, ['kind', 'chat']), look: pick(look, LOOK_FIELDS) } : null;
};

const routineSwitch: Said = (message) => (isId(message.id) && !String(message.id).includes(PARENT) && typeof message.enabled === 'boolean' ? pick(message, ['kind', 'id', 'enabled']) : null);

const MAX_RUN_FILES = 30;
const MAX_DIFF_LINES = 200;
const MAX_RUN_LINES = 2500;
const MAX_LINE_TEXT = 300;
const MAX_RUN_TEXT = 4000;
const MAX_PLAN = 30;
const RUN_FIELDS = ['id', 'chat', 'agent', 'branch', 'status', 'conflicts', 'note', 'pr'];

type Hunk = { lines: Wire[] };

type Budget = { lines: number };

const asRows = (value: unknown): Wire[] => (Array.isArray(value) ? (value as Wire[]) : []);

const shortLine = (line: Wire): Wire => ({ ...pick(line, ['kind', 'old', 'now']), text: String(line.text ?? '').slice(0, MAX_LINE_TEXT) });

const cutDiff = (diff: Wire, budget: Budget): Wire => {
  const room = Math.max(0, Math.min(MAX_DIFF_LINES, budget.lines));
  const all = asRows(diff.hunks).flatMap((hunk) => asRows(hunk.lines));
  const kept = all.slice(0, room).map(shortLine);
  budget.lines -= kept.length;

  return { ...pick(diff, ['path', 'added', 'removed']), hunks: [{ lines: kept } as Hunk], ...(kept.length < all.length || diff.truncated === true ? { truncated: true } : {}) };
};

const runFile = (file: Wire, budget: Budget): Wire => {
  const readable = isText(file.path) && !protectedPath(file.path, Access.Read) && typeof file.diff === 'object' && file.diff !== null;

  return { ...pick(file, ['path', 'kind']), diff: readable ? cutDiff(file.diff as Wire, budget) : null };
};

const runOf = (run: Wire, budget: Budget): Wire => ({
  ...pick(run, RUN_FIELDS),
  prompt: String(run.prompt ?? '').slice(0, MAX_RUN_TEXT),
  summary: String(run.summary ?? '').slice(0, MAX_RUN_TEXT),
  plan: asRows(run.plan).slice(0, MAX_PLAN),
  files: asRows(run.files).slice(0, MAX_RUN_FILES).map((file) => runFile(file, budget))
});

const runs: Heard = (message) => {
  const budget: Budget = { lines: MAX_RUN_LINES };

  return { kind: message.kind, runs: asRows(message.runs).map((run) => runOf(run, budget)) };
};

const SAYS: Record<PhoneSet, Record<string, Said>> = {
  [PhoneSet.Chats]: {
    'ai-list': passing,
    'ai-start': textFields(['agent'], ['slug', 'request', 'project']),
    'ai-adopt': aiAdopt,
    'ai-open': openChat,
    'ai-send': named,
    'ai-switch': switchAgent,
    'ai-cancel': textFields([], ['chat']),
    'ai-queue-edit': queueEdit,
    'ai-rename': rename,
    'ai-archive': archive,
    'feego-face-set': faceSet,
    'routines-list': passing,
    'routine-enable': routineSwitch,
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
    'never-again-add': neverAdd,
    'agent-run-approve': cardId,
    'agent-run-reject': cardId,
    'swipes-list': passing,
    'inbox-mark': inboxMark,
    'swipes-reply': noteReply,
    'swipes-run': noteDismiss,
    'proposal-undo': cardId,
    'proposal-pictures': cardId,
    checkpoints: passing,
    'checkpoint-back': checkpointRef,
    comments: passing,
    'comment-add': commentReply,
    'ai-image-get': imageGet,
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

const ROUTINE_FIELDS = ['id', 'name', 'enabled', 'trigger', 'agent', 'prompt', 'model', 'next', 'runsToday', 'runsPerDay', 'needsHost', 'history', 'running'];

const routines: Heard = (message) => ({ ...pick(message, ['kind', 'problems', 'note']), routines: asRows(message.routines).map((row) => pick(row, ROUTINE_FIELDS)) });

const whole: Heard = (message) => message;

const readable: Heard = (message) => {
  const values = typeof message.values === 'object' && message.values !== null ? (message.values as Wire) : {};

  return { kind: message.kind, values: Object.fromEntries(PHONE_READS.filter((key) => key in values).map((key) => [key, values[key]])) };
};

const imageData: Heard = (message) => (isText(message.data) && message.data.length > MAX_IMAGE_DATA_CHARS ? { ...pick(message, ['kind', 'hash', 'mimeType']), tooBig: true } : message);

const team: Heard = (message) => ({ kind: message.kind, agents: (Array.isArray(message.agents) ? message.agents : []).map((agent: Wire) => pick(agent, TEAM_FIELDS)) });

const versions: Heard = (message) => ({ ...pick(message, ['kind', 'possible', 'say']), checkpoints: asRows(message.checkpoints).map((row) => pick(row, CHECKPOINT_FIELDS)) });

const comments: Heard = (message) => ({ ...pick(message, ['kind', 'enabled', 'error']), comments: asRows(message.comments).map((row) => pick(row, COMMENT_FIELDS)) });

const NOTE_FIELDS = ['id', 'agent', 'title', 'at', 'chat', 'preview'];

const shownIds = (ids: unknown): string[] => (Array.isArray(ids) ? ids.filter(isShown) : []);

const notes: Heard = (message) => ({ kind: message.kind, marks: { seen: shownIds((message.marks as Wire | undefined)?.seen), later: shownIds((message.marks as Wire | undefined)?.later) }, cards: asRows(message.cards).filter((card) => isNote(card.id)).map((card) => pick(card, NOTE_FIELDS)) });

const HEARS: Record<PhoneSet, Record<string, Heard>> = {
  [PhoneSet.Chats]: {
    'ai-chats': whole,
    'ai-chat': whole,
    'ai-event': whole,
    'ai-change': whole,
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
    swipes: notes,
    'swipes-outcome': whole,
    'proposal-picture': whole,
    checkpoints: versions,
    'checkpoint-back': whole,
    comments,
    'ai-image-data': imageData,
    'phone-file-data': whole,
    'agent-runs': runs,
    routines,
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

const NAMES_FILE = ['phone-file', 'phone-show'];

export const refusalReason = (message: Wire): 'private' | undefined => (NAMES_FILE.includes(String(message.kind)) && isText(message.path) && protectedPath(message.path, Access.Read) ? 'private' : undefined);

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
