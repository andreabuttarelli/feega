import { describe, expect, it } from 'vitest';
import { MessageOrigin, ToHost, type HostMessage } from '../../messages';
import { askFirst } from './ask-first';
import { EMPTY_BOOK, type Book } from './book';
import { fixesOffer, panelSend, teamOffers } from './panel';

type Sending = Extract<HostMessage, { kind: ToHost.AiSend }>;

const TASK = { title: 'Fixing 2 problems on /pricing', rows: [], queued: 0 };

const proposing = { kind: ToHost.Propose as const, agent: 'designer', findings: [{ key: 'a', text: 'tap targets small', route: '/pricing' }, { key: 'b', text: 'images without alt text', route: '/pricing' }], text: 'Fix the two problems.', task: TASK };

function setup() {
  const sent: { text: string; chat?: string; brief?: string }[] = [];
  const exchanged: { chat?: string; typed: string; reply: string }[] = [];
  const tasks: string[] = [];
  const said: string[] = [];
  const started: { request?: string }[] = [];
  let book: Book = EMPTY_BOOK;
  const asks = askFirst({
    book: { load: async () => book, save: async (next) => void (book = next) },
    history: async () => [40_000],
    remaining: async () => null,
    say: async (_agent, text) => (said.push(text), true),
    run: { task: async (agent, text) => void tasks.push(`${agent}: ${text}`), wake: async () => undefined, routine: async () => undefined },
    now: () => 1_000,
    newId: () => 'a1'
  });
  const ai = {
    slugOf: () => 'designer',
    chatIdOf: () => 'chat-1',
    exchange: (chat: string | undefined, typed: string, reply: string) => void exchanged.push({ chat, typed, reply }),
    start: async (_agent: string, _role: unknown, _placed?: unknown, request?: string) => void started.push({ request }),
    send: async (text: string, _context: string | null, _images: Sending['images'], chat?: string, _by?: unknown, _files?: unknown, brief?: string) => void sent.push({ text, chat, brief })
  };
  const send = panelSend({ asks, ai, roleOf: async () => null, authored: () => undefined });
  const typed = (text: string, over: Partial<Sending> = {}) => send({ kind: ToHost.AiSend, text, context: null, images: [], chat: 'chat-1', ...over });

  return { asks, send, typed, sent, exchanged, tasks, said, started };
}

describe('opening the editor with problems found', () => {
  it('posts a chat proposal and starts no agent run', async () => {
    const { asks, sent, tasks, said } = setup();

    await asks.propose(fixesOffer(proposing));

    expect(said).toEqual(['Found 2 things on /pricing: tap targets small, images without alt text. Fix them? About 40k tokens.']);
    expect(sent).toEqual([]);
    expect(tasks).toEqual([]);
  });

  it('the team start asks for each role the same way', async () => {
    const { asks, said, tasks } = setup();
    const offers = teamOffers({ kind: ToHost.AgentTasks, tasks: [{ slug: 'designer', text: 'Start.', offer: 'a design pass', connect: [] }, { slug: 'developer', text: 'Check.', offer: 'a check of errors' }] });

    for (const offer of offers) {
      await asks.propose(offer);
    }

    expect(said).toEqual(['I would start with a design pass. Go ahead? About 40k tokens.', 'I would start with a check of errors. Go ahead? About 40k tokens.']);
    expect(tasks).toEqual([]);
  });
});

describe('the answer typed in the agent chat', () => {
  it('a yes shows the user message, answers, and starts the work', async () => {
    const { asks, typed, exchanged, tasks, sent } = setup();
    await asks.propose(fixesOffer(proposing));

    await typed('sì');

    expect(exchanged).toEqual([{ chat: 'chat-1', typed: 'sì', reply: 'On it.' }]);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toContain('Fix the two problems.');
    expect(tasks[0]).toContain('about 40k tokens');
    expect(sent).toEqual([]);
  });

  it('a no shows the exchange and runs nothing', async () => {
    const { asks, typed, exchanged, tasks, sent } = setup();
    await asks.propose(fixesOffer(proposing));

    await typed('no');

    expect(exchanged).toHaveLength(1);
    expect(tasks).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('anything else is a normal turn that carries the proposal', async () => {
    const { asks, typed, sent, tasks } = setup();
    await asks.propose(fixesOffer(proposing));

    await typed('only the first');

    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toBe('only the first');
    expect(sent[0]!.brief).toContain('tap targets small');
    expect(tasks).toEqual([]);
  });

  it('with nothing proposed, a message is a normal turn', async () => {
    const { typed, sent, exchanged } = setup();

    await typed('yes');

    expect(sent).toEqual([{ text: 'yes', chat: 'chat-1', brief: undefined }]);
    expect(exchanged).toEqual([]);
  });

  it('work Feega sends itself never counts as an answer', async () => {
    const { asks, typed, sent, tasks } = setup();
    await asks.propose(fixesOffer(proposing));

    await typed('yes', { origin: MessageOrigin.Feega });

    expect(sent).toHaveLength(1);
    expect(tasks).toEqual([]);
  });
});

describe('Ask agent that starts a chat', () => {
  it('answers in the chat it started, for the panel that asked', async () => {
    const { typed, started, sent } = setup();

    await typed('make it rounder', { chat: undefined, run: 'claude' as never, request: 'request-7' });

    expect(started).toEqual([{ request: 'request-7' }]);
    expect(sent).toEqual([{ text: 'make it rounder', chat: undefined, brief: undefined }]);
  });
});
