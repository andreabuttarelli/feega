import { describe, expect, it } from 'vitest';
import { ItemKind, type Item } from '../transport/types';
import type { Waiting } from './wake';
import { DIRECT_MAX_CHARS, DIRECT_MAX_TURNS, answeredAt, directAllowed, directTurns } from './direct-allowed';

const answered = (mid: string, chat: string | null, reply = 'ok'): Waiting => ({ mid, text: mid, chat, at: 1, reply });

const base = (overrides: Partial<Parameters<typeof directAllowed>[0]> = {}) => ({
  signedIn: true,
  cloud: true,
  chat: null,
  agent: 'feega',
  files: 0,
  context: null,
  photos: 0,
  chips: 0,
  open: false,
  waiting: [] as Waiting[],
  loaded: false,
  items: [] as Item[],
  ...overrides
});

describe('directAllowed', () => {
  it('allows a new chat in any Cloud project when nothing blocks it', () => {
    expect(directAllowed(base())).toBe(true);
    expect(directAllowed(base({ waiting: [answered('m1', null)] }))).toBe(true);
  });

  it('refuses when signed out, not cloud, project open, or attachments exist', () => {
    expect(directAllowed(base({ signedIn: false }))).toBe(false);
    expect(directAllowed(base({ cloud: false }))).toBe(false);
    expect(directAllowed(base({ open: true }))).toBe(false);
    expect(directAllowed(base({ files: 1 }))).toBe(false);
    expect(directAllowed(base({ context: 'ctx' }))).toBe(false);
    expect(directAllowed(base({ photos: 1 }))).toBe(true);
    expect(directAllowed(base({ chips: 1 }))).toBe(false);
  });

  it('refuses an earlier chat that another agent answers', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'hi' }, { kind: ItemKind.Agent, text: 'hello' }];

    expect(directAllowed(base({ chat: 'c1', loaded: true, items, agent: 'claude' }))).toBe(false);
  });

  it('refuses when waiting has another chat, an unanswered message, or too many', () => {
    expect(directAllowed(base({ waiting: [answered('m1', 'c1')] }))).toBe(false);
    expect(directAllowed(base({ waiting: [{ mid: 'm1', text: 'hi', chat: null, at: 1 }] }))).toBe(false);
    expect(directAllowed(base({ waiting: Array.from({ length: 20 }, (_, i) => answered(`m${i}`, null)) }))).toBe(false);
  });

  it('allows an existing chat when loaded and last item is answered', () => {
    const items: Item[] = [
      { kind: ItemKind.User, text: 'hi' },
      { kind: ItemKind.Agent, text: 'hello' }
    ];

    expect(directAllowed(base({ chat: 'c1', loaded: true, items }))).toBe(true);
    expect(directAllowed(base({ chat: 'c1', loaded: true, items, waiting: [answered('m1', 'c1')] }))).toBe(true);
  });

  it('allows a follow-up when the last user item is an answered waiting message', () => {
    const items: Item[] = [
      { kind: ItemKind.User, text: 'hi' },
      { kind: ItemKind.Agent, text: 'hello' },
      { kind: ItemKind.User, text: 'again', mids: ['m2'] }
    ];

    expect(directAllowed(base({ chat: 'c1', loaded: true, items, waiting: [answered('m2', 'c1', 'sure')] }))).toBe(true);
  });

  it('refuses an existing chat when history is not loaded or last item waits', () => {
    expect(directAllowed(base({ chat: 'c1', loaded: false, items: [{ kind: ItemKind.Agent, text: 'hi' }] }))).toBe(false);
    expect(directAllowed(base({ chat: 'c1', loaded: true, items: [{ kind: ItemKind.User, text: 'hi' }] }))).toBe(false);
    expect(directAllowed(base({ chat: 'c1', loaded: true, items: [{ kind: ItemKind.Permission, id: 'p1', title: 'Run?', options: [], diffs: [] }] }))).toBe(false);
  });
});

describe('directTurns', () => {
  it('keeps only user and agent texts and skips tools, notes and thoughts', () => {
    const history: Item[] = [
      { kind: ItemKind.User, text: 'first' },
      { kind: ItemKind.Thought, text: 'hmm' },
      { kind: ItemKind.Tool, tool: { id: 't1', title: 'ls', state: 'done' as never, kind: 'other', diffs: [], command: null, parent: null } },
      { kind: ItemKind.Note, text: 'note' },
      { kind: ItemKind.Agent, text: 'reply' }
    ];

    expect(directTurns(history, [], 'next')).toEqual([
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'reply' },
      { role: 'user', content: 'next' }
    ]);
  });

  it('joins consecutive turns of the same role', () => {
    const history: Item[] = [
      { kind: ItemKind.User, text: 'a' },
      { kind: ItemKind.User, text: 'b' },
      { kind: ItemKind.Agent, text: 'c' },
      { kind: ItemKind.Agent, text: 'd' }
    ];

    expect(directTurns(history, [], 'next')).toEqual([
      { role: 'user', content: 'a\n\nb' },
      { role: 'assistant', content: 'c\n\nd' },
      { role: 'user', content: 'next' }
    ]);
  });

  it('drops leading assistant turns so the list starts with user', () => {
    const history: Item[] = [
      { kind: ItemKind.Agent, text: 'opening' },
      { kind: ItemKind.User, text: 'question' },
      { kind: ItemKind.Agent, text: 'answer' }
    ];

    expect(directTurns(history, [], 'next')).toEqual([
      { role: 'user', content: 'question' },
      { role: 'assistant', content: 'answer' },
      { role: 'user', content: 'next' }
    ]);
  });

  it('cuts history to the last 40 turns keeping newest', () => {
    const history: Item[] = Array.from({ length: DIRECT_MAX_TURNS + 6 }, (_, i) => ({
      kind: i % 2 === 0 ? ItemKind.User : ItemKind.Agent,
      text: `t${i}`
    }));

    const turns = directTurns(history, [], 'final');

    expect(turns[0]).toEqual({ role: 'user', content: 't6' });
    expect(turns.at(-1)).toEqual({ role: 'user', content: 'final' });
    expect(turns.length).toBeLessThanOrEqual(DIRECT_MAX_TURNS + 1);
  });

  it('waits for the project when the phone holds nothing of an existing chat', () => {
    const check = { signedIn: true, cloud: true, chat: 'c1', agent: 'feega', files: 0, context: null, photos: 0, chips: 0, open: false, waiting: [], loaded: true };

    expect(directAllowed({ ...check, items: [] })).toBe(false);
    expect(directAllowed({ ...check, items: [{ kind: ItemKind.User, text: 'hi' }, { kind: ItemKind.Agent, text: 'hello' }] })).toBe(true);
  });

  it('cuts history to 60,000 characters keeping newest', () => {
    const chunk = 'x'.repeat(35_000);
    const history: Item[] = [
      { kind: ItemKind.User, text: chunk },
      { kind: ItemKind.Agent, text: chunk },
      { kind: ItemKind.User, text: 'keep-u' },
      { kind: ItemKind.Agent, text: 'keep-a' }
    ];

    const turns = directTurns(history, [], 'now');
    const historyChars = turns.slice(0, -1).reduce((sum, turn) => sum + turn.content.length, 0);

    expect(historyChars).toBeLessThanOrEqual(DIRECT_MAX_CHARS);
    expect(turns).toEqual([
      { role: 'user', content: 'keep-u' },
      { role: 'assistant', content: 'keep-a' },
      { role: 'user', content: 'now' }
    ]);
  });

  it('appends waiting turns without duplicating optimistic user items', () => {
    const history: Item[] = [
      { kind: ItemKind.User, text: 'old' },
      { kind: ItemKind.Agent, text: 'old-r' },
      { kind: ItemKind.User, text: 'w1', mids: ['m1'] }
    ];
    const waiting: Waiting[] = [{ mid: 'm1', text: 'w1', chat: 'c1', at: 1, reply: 'r1' }];

    expect(directTurns(history, waiting, 'new')).toEqual([
      { role: 'user', content: 'old' },
      { role: 'assistant', content: 'old-r' },
      { role: 'user', content: 'w1' },
      { role: 'assistant', content: 'r1' },
      { role: 'user', content: 'new' }
    ]);
  });

  it('carries cloud picture ids in turns', () => {
    const history: Item[] = [
      {
        kind: ItemKind.User,
        text: 'look',
        mids: ['m1'],
        images: [{ cloudId: '50000000-0000-4000-8000-000000000001', mimeType: 'image/png' }]
      },
      { kind: ItemKind.Agent, text: 'ok' }
    ];
    const waiting: Waiting[] = [{ mid: 'm2', text: 'again', chat: 'c1', at: 1, pictures: ['50000000-0000-4000-8000-000000000002'] }];

    expect(directTurns(history, waiting, 'now', ['50000000-0000-4000-8000-000000000003'])).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'look' },
          { type: 'image', id: '50000000-0000-4000-8000-000000000001' }
        ]
      },
      { role: 'assistant', content: 'ok' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'again' },
          { type: 'image', id: '50000000-0000-4000-8000-000000000002' },
          { type: 'text', text: '\n\n' },
          { type: 'text', text: 'now' },
          { type: 'image', id: '50000000-0000-4000-8000-000000000003' }
        ]
      }
    ]);
  });
});

describe('answeredAt', () => {
  it('finds the answer behind a note, and not the answer of the next message', () => {
    const user = (text: string): Item => ({ kind: ItemKind.User, text });
    const agent: Item = { kind: ItemKind.Agent, text: 'ok' };
    const thought = { kind: ItemKind.Thought, text: 'hm' } as Item;

    expect(answeredAt([user('a'), thought, agent], 0)).toBe(true);
    expect(answeredAt([user('a'), user('b'), agent], 0)).toBe(false);
  });
});
