import { UNATTENDED } from '../memory/taint';
import type { ChatFacts } from '../memory/memory-host';

export const NOTIFY_LIMIT_PER_HOUR = 10;
export const NOTIFY_MAX_CHARS = 1000;

const HOUR_MS = 60 * 60 * 1000;
const SEND = 'Send';
const NO_AGENT = 'agent';

export enum NotifyOutcome {
  Sent = 'sent',
  NotConnected = 'not_connected',
  Limited = 'limited',
  Refused = 'refused',
  Unreachable = 'unreachable'
}

export type Outgoing = { text: string; agent: string; project: string; chat: string };

export type NotifyHostDeps = {
  chat: (id: string) => ChatFacts | null;
  agentOf: (id: string) => Promise<string | null>;
  project: () => string;
  confirm: (question: string, yes: string) => Promise<boolean>;
  deliver: ((message: Outgoing) => Promise<NotifyOutcome>) | null;
  now: () => number;
};

export type NotifyReply = { outcome: NotifyOutcome; note: string };

const NOTES: Record<NotifyOutcome, string> = {
  [NotifyOutcome.Sent]: 'Sent to the user on Telegram.',
  [NotifyOutcome.NotConnected]: 'Telegram is not connected. The user can connect it with Connect Telegram in Feega settings. Carry on without messaging them.',
  [NotifyOutcome.Limited]: 'Too many messages. At most 10 an hour per agent and project. Carry on without messaging the user.',
  [NotifyOutcome.Refused]: 'The message was not sent.',
  [NotifyOutcome.Unreachable]: 'Feega could not be reached, so the message was not sent. Try again later.'
};

const NOT_A_HOST = 'This editor is not a paired Feega host, so it cannot message Telegram. The user can run npx feega host to pair this computer. Telegram is not connected here.';

const reply = (outcome: NotifyOutcome, note: string = NOTES[outcome]): NotifyReply => ({ outcome, note });

export function notifyHost(deps: NotifyHostDeps): (ask: { chat: string; text: string }) => Promise<NotifyReply> {
  const recent = new Map<string, number[]>();

  return async ({ chat, text }) => {
    const said = text.trim();
    if (!said || said.length > NOTIFY_MAX_CHARS) {
      return reply(NotifyOutcome.Refused, `A message needs 1 to ${NOTIFY_MAX_CHARS} characters of plain text.`);
    }
    if (!deps.deliver) {
      return reply(NotifyOutcome.NotConnected, NOT_A_HOST);
    }

    const taint = (deps.chat(chat) ?? { slug: null, taint: UNATTENDED }).taint;
    if (taint !== null && !(await deps.confirm(`An agent wants to message you on Telegram. ${taint}, so Feega asks first.`, SEND))) {
      return reply(NotifyOutcome.Refused, 'The user did not approve the message.');
    }

    const agent = (await deps.agentOf(chat)) ?? NO_AGENT;
    const project = deps.project();
    const key = `${project}\n${agent}`;
    const at = deps.now();
    const window = (recent.get(key) ?? []).filter((sentAt) => at - sentAt < HOUR_MS);
    if (window.length >= NOTIFY_LIMIT_PER_HOUR) {
      return reply(NotifyOutcome.Limited);
    }

    const outcome = await deps.deliver({ text: said, agent, project, chat });
    recent.set(key, outcome === NotifyOutcome.Sent ? [...window, at] : window);

    return reply(outcome);
  };
}
