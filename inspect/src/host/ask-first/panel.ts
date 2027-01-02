import { MessageOrigin, ToHost, type HostMessage, type Sender } from '../../messages';
import type { RoleStart } from '../ai/ai-chat';
import type { AskFirst } from './ask-first';
import { HeardKind } from './ask-first';
import { Starter, type Offer } from './starters';

type Sending = Extract<HostMessage, { kind: ToHost.AiSend }>;

type Proposing = Extract<HostMessage, { kind: ToHost.Propose }>;

type Chat = {
  slugOf: (id?: string, author?: string) => string | null;
  lastSaid: (slug: string, id?: string, author?: string) => string | null;
  chatIdOf: (slug: string, author?: string) => string | undefined;
  exchange: (id: string | undefined, typed: string, reply: string, by?: Sender, author?: string) => void;
  start: (agent: NonNullable<Sending['run']>, role: RoleStart | null, placed?: (chat: string) => void, request?: string, cwd?: string, author?: string) => Promise<unknown>;
  send: (text: string, context: string | null, images: Sending['images'], id?: string, by?: Sender, files?: Sending['files'], brief?: string, heard?: () => void, author?: string, run?: Sending['run']) => Promise<unknown>;
};

type Deps = { asks: Pick<AskFirst, 'heard'>; ai: Chat; roleOf: (slug: string | undefined) => Promise<RoleStart | null>; authored: (m: Pick<Sending, 'origin' | 'task'>) => Sender | undefined };

export const fixesOffer = (m: Proposing): Offer => ({ starter: Starter.Fixes, agent: m.agent, findings: m.findings, payload: { text: m.text, by: { origin: MessageOrigin.Feega, task: m.task } } });

export function panelSend({ asks, ai, roleOf, authored }: Deps): (m: Sending, note?: string, author?: string) => Promise<void> {
  return async (m, note, author) => {
    const slug = m.origin === MessageOrigin.Feega ? null : (m.slug ?? ai.slugOf(m.chat, author));
    const heard = slug === null ? { kind: HeardKind.Pass as const } : await asks.heard(slug, m.text, ai.lastSaid(slug, m.chat, author));
    const starts = Boolean(m.run) && !m.chat;
    const sender = m.mid ? { ...authored(m), mids: [m.mid] } : authored(m);
    const chat = starts ? undefined : (m.chat ?? (heard.kind === HeardKind.Pass || slug === null ? undefined : ai.chatIdOf(slug, author)));
    if (heard.kind === HeardKind.Settled) {
      ai.exchange(chat, m.text, heard.ack, sender, author);

      return;
    }
    if (m.run && starts) {
      await ai.start(m.run, await roleOf(m.slug), undefined, m.request, undefined, author);
    }

    await ai.send(m.text, m.context, m.images, chat, sender, m.files, heard.kind === HeardKind.Brief ? heard.brief : note, undefined, author, m.run);
  };
}
