export type TgUser = { id: number };

export type TgMessage = { text?: string; from?: TgUser; chat: { id: number } };

export type TgCallback = { id: string; from: TgUser; data?: string; message?: { message_id: number; chat: { id: number } } };

export type Update = { update_id: number; message?: TgMessage; callback_query?: TgCallback };

export enum Intent {
  Start = 'start',
  Disconnect = 'disconnect',
  Projects = 'projects',
  Agents = 'agents',
  Help = 'help',
  Say = 'say',
  PickProject = 'pick-project',
  PickChat = 'pick-chat',
  Apply = 'apply',
  Skip = 'skip',
  Approvals = 'approvals',
  Allow = 'allow',
  Deny = 'deny'
}

export type Routed = { intent: Intent; arg: string; chat: number; user: number; callbackId?: string; messageId?: number };

const COMMANDS: Record<string, Intent> = {
  '/start': Intent.Start,
  '/disconnect': Intent.Disconnect,
  '/projects': Intent.Projects,
  '/agents': Intent.Agents,
  '/approvals': Intent.Approvals,
  '/help': Intent.Help
};

const BUTTONS: Record<string, Intent> = {
  p: Intent.PickProject,
  c: Intent.PickChat,
  a: Intent.Apply,
  s: Intent.Skip,
  y: Intent.Allow,
  n: Intent.Deny
};

const BUTTON_PREFIX = Object.fromEntries(Object.entries(BUTTONS).map(([prefix, intent]) => [intent, prefix])) as Record<string, string>;

const BUTTON_SEPARATOR = ':';
const KEY_RADIX = 36;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

export function keyOf(value: string): string {
  let hash = FNV_OFFSET;
  for (let i = 0; i < value.length; i++) {
    hash = Math.imul(hash ^ value.charCodeAt(i), FNV_PRIME) >>> 0;
  }

  return hash.toString(KEY_RADIX);
}

export const callbackData = (intent: Intent, value: string): string => `${BUTTON_PREFIX[intent]}${BUTTON_SEPARATOR}${keyOf(value)}`;

function commandOf(text: string): { intent: Intent; arg: string } {
  const [head, ...rest] = text.trim().split(/\s+/);
  const name = head.split('@')[0].toLowerCase();

  return { intent: COMMANDS[name] ?? Intent.Help, arg: rest.join(' ') };
}

function fromMessage(message: TgMessage): Routed | null {
  const text = message.text?.trim();
  if (!text || !message.from) {
    return null;
  }

  const base = { chat: message.chat.id, user: message.from.id };

  return text.startsWith('/') ? { ...commandOf(text), ...base } : { intent: Intent.Say, arg: text, ...base };
}

function fromButton(press: TgCallback): Routed | null {
  const [prefix, key] = (press.data ?? '').split(BUTTON_SEPARATOR);
  const intent = BUTTONS[prefix];
  if (!intent || !key || !press.message) {
    return null;
  }

  return { intent, arg: key, chat: press.message.chat.id, user: press.from.id, callbackId: press.id, messageId: press.message.message_id };
}

export function routeUpdate(update: Update): Routed | null {
  if (update.callback_query) {
    return fromButton(update.callback_query);
  }

  return update.message ? fromMessage(update.message) : null;
}
