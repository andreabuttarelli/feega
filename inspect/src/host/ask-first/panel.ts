import { MessageOrigin, ToHost, type HostMessage, type Sender } from '../../messages';
import type { RoleStart } from '../ai/ai-chat';
import type { AskFirst } from './ask-first';
import { HeardKind } from './ask-first';
import { Starter, type Offer } from './starters';

type Sending = Extract<HostMessage, { kind: ToHost.AiSend }>;

type Proposing = Extract<HostMessage, { kind: ToHost.Propose }>;

type Chat = {
  slugOf: (id?: string) => string | null;
  lastSaid: (slug: string, id?: string) => string | null;
  chatIdOf: (slug: string) => string | undefined;
  exchange: (id: string | undefined, typed: string, reply: string, by?: Sender) => void;
  start: (agent: NonNullable<Sending['run']>, role: RoleStart | null, placed?: (chat: string) => void, request?: string) => Promise<unknown>;
  send: (text: string, context: string | null, images: Sending['images'], id?: string, by?: Sender, files?: Sending['files'], brief?: string) => Promise<unknown>;
};

type Deps = { asks: Pick<AskFirst, 'heard'>; ai: Chat; roleOf: (slug: string | undefined) => Promise<RoleStart | null>; authored: (m: Pick<Sending, 'origin' | 'task'>) => Sender | undefined };

export const fixesOffer = (m: Proposing): Offer => ({ starter: Starter.Fixes, agent: m.agent, findings: m.findings, payload: { text: m.text, by: { origin: MessageOrigin.Feega, task: m.task } } });

export function panelSend({ asks, ai, roleOf, authored }: Deps): (m: Sending, note?: string) => Promise<void> {
  return async (m, note) => {
    const slug = m.origin === MessageOrigin.Feega ? null : (m.slug ?? ai.slugOf(m.chat));
    const heard = slug === null ? { kind: HeardKind.Pass as const } : await asks.heard(slug, m.text, ai.lastSaid(slug, m.chat));
    const starts = Boolean(m.run) && !m.chat;
    const sender = m.mid ? { ...authored(m), mids: [m.mid] } : authored(m);
    const chat = starts ? undefined : (m.chat ?? (heard.kind === HeardKind.Pass || slug === null ? undefined : ai.chatIdOf(slug)));
    if (heard.kind === HeardKind.Settled) {
      ai.exchange(chat, m.text, heard.ack, sender);

      return;
    }
    if (m.run && starts) {
      await ai.start(m.run, await roleOf(m.slug), undefined, m.request);
    }

    await ai.send(m.text, m.context, m.images, chat, sender, m.files, heard.kind === HeardKind.Brief ? heard.brief : note);
  };
}
