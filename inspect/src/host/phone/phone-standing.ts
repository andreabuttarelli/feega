import { AgentState } from '../../agents/agent-state';
import { ChatDetail } from '../../chat-detail';
import { SettingKey } from '../../settings';
import { AcpId } from '../ai/acp-agents';
import { Policy } from '../ai/permission-policy';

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

const carriesData = (file: unknown): boolean => typeof file === 'object' && file !== null && isText((file as Wire).name) && isText((file as Wire).data);

const send: Said = (message) => {
  const named = (field: string, ok: (value: unknown) => boolean) => message[field] === undefined || ok(message[field]);

  if (!isText(message.text) || !isTextOrAbsent(message.chat) || !named('run', (value) => isOneOf(AcpId, value)) || !named('slug', isSlug)) {
    return null;
  }

  const kept = pick(message, ['kind', 'text', 'context', 'images', 'chat', 'run', 'slug']);

  return Array.isArray(message.files) ? { ...kept, files: message.files.filter(carriesData) } : kept;
};

const setting: Said = (message) => {
  const accepts = isText(message.key) ? PHONE_WRITES[message.key as SettingKey] : undefined;

  return accepts?.(message.value) ? pick(message, ['kind', 'key', 'value']) : null;
};

const policy: Said = (message) => (isOneOf(Policy, message.policy) ? pick(message, ['kind', 'policy']) : null);

const agentState: Said = (message) => (isSlug(message.slug) && isOneOf(AgentState, message.state) ? pick(message, ['kind', 'slug', 'state']) : null);

const SAYS: Record<PhoneSet, Record<string, Said>> = {
  [PhoneSet.Chats]: {
    'ai-list': passing,
    'ai-start': textFields(['agent'], ['slug', 'request']),
    'ai-open': textFields(['chat'], ['request']),
    'ai-send': send,
    'ai-cancel': textFields([], ['chat']),
    'ai-queue-remove': textFields(['id'], ['chat']),
    'ai-answer': answer,
    'proposals-list': passing,
    'proposal-accept': textFields(['id']),
    'proposal-discard': textFields(['id']),
    'agent-run-approve': textFields(['id']),
    'agent-run-reject': textFields(['id']),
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
    'ai-agents': whole,
    'ai-policy': whole,
    'ai-upgrade': whole,
    'agent-defs': team,
    proposals: whole,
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
