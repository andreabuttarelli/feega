import { describe, expect, it } from 'vitest';
import { EventKind, ItemKind, ToolState, type Item } from '../transport/types';
import { applyEvent, withFirst, withoutLastSaid } from './thread';

const tool = (state: ToolState) => ({ id: 't1', title: 'Edit hero.tsx', state, kind: 'edit', diffs: [], command: null, parent: null });

describe('applyEvent', () => {
  it('keeps the pictures of the user message', () => {
    const items = applyEvent([], { kind: EventKind.Said, text: 'what is this?', images: [{ uri: 'file:///a.jpg' }] });

    expect(items).toEqual([{ kind: ItemKind.User, text: 'what is this?', context: null, images: [{ uri: 'file:///a.jpg' }] }]);
  });

  it('shows a refusal as an error line', () => {
    expect(applyEvent([], { kind: EventKind.Refused, of: 'ai-send', text: 'No.' })).toEqual([{ kind: ItemKind.Error, text: 'No.' }]);
  });

  it('takes back the last message with that text when it was not delivered', () => {
    const items: Item[] = [
      { kind: ItemKind.User, text: 'same' },
      { kind: ItemKind.Agent, text: 'ok' },
      { kind: ItemKind.User, text: 'same' }
    ];

    expect(withoutLastSaid(items, 'same')).toEqual([items[0], items[1]]);
    expect(withoutLastSaid(items, 'other')).toEqual(items);
  });

  it('appends the user message', () => {
    const items = applyEvent([], { kind: EventKind.Said, text: 'cut the clicks' });
    expect(items).toEqual([{ kind: ItemKind.User, text: 'cut the clicks', context: null }]);
  });

  it('grows the last agent message instead of adding a new one', () => {
    let items: Item[] = [];
    items = applyEvent(items, { kind: EventKind.Delta, text: 'Looking ' });
    items = applyEvent(items, { kind: EventKind.Delta, text: 'at it' });
    expect(items).toEqual([{ kind: ItemKind.Agent, text: 'Looking at it' }]);
  });

  it('starts a new agent message after a tool step', () => {
    let items: Item[] = [];
    items = applyEvent(items, { kind: EventKind.Delta, text: 'a' });
    items = applyEvent(items, { kind: EventKind.Tool, tool: tool(ToolState.Running) });
    items = applyEvent(items, { kind: EventKind.Delta, text: 'b' });
    expect(items.map((i) => i.kind)).toEqual([ItemKind.Agent, ItemKind.Tool, ItemKind.Agent]);
  });

  it('replaces a tool step by id when it finishes', () => {
    let items: Item[] = [];
    items = applyEvent(items, { kind: EventKind.Tool, tool: tool(ToolState.Running) });
    items = applyEvent(items, { kind: EventKind.Tool, tool: tool(ToolState.Done) });
    expect(items).toEqual([{ kind: ItemKind.Tool, tool: tool(ToolState.Done) }]);
  });

  it('keeps previews as cards', () => {
    const preview = { id: 'p1', title: 'Pricing', route: '/pricing', url: 'https://x.test/pricing' };
    const items = applyEvent([], { kind: EventKind.Preview, preview });
    expect(items).toEqual([{ kind: ItemKind.Preview, preview }]);
  });
});

describe('permissions in a thread', () => {
  const options = [{ id: 'yes', name: 'Allow', allows: true }];

  it('shows a request and removes it once answered', () => {
    let items: Item[] = [];
    items = applyEvent(items, { kind: EventKind.Permission, id: 'q1', title: 'Run tests', options, diffs: [] });
    expect(items).toEqual([{ kind: ItemKind.Permission, id: 'q1', title: 'Run tests', options, diffs: [] }]);

    items = applyEvent(items, { kind: EventKind.Answered, id: 'q1' });
    expect(items).toEqual([]);
  });

  it('adds failures and notices as their own rows', () => {
    let items: Item[] = [];
    items = applyEvent(items, { kind: EventKind.Failed, text: 'No login' });
    items = applyEvent(items, { kind: EventKind.Notice, text: 'Compacted' });
    expect(items).toEqual([{ kind: ItemKind.Error, text: 'No login' }, { kind: ItemKind.Note, text: 'Compacted' }]);
  });

  it('an unsent message is a row of its own, and trying again removes it', () => {
    let items: Item[] = [{ kind: ItemKind.User, text: 'hi' }];
    items = applyEvent(items, { kind: EventKind.Unsent, text: "Can't reach your computer." });
    expect(items.at(-1)).toEqual({ kind: ItemKind.Error, text: "Can't reach your computer.", unsent: true });
    expect(applyEvent(items, { kind: EventKind.Retried })).toEqual([{ kind: ItemKind.User, text: 'hi' }]);
  });

  it('leaves the items alone for working and queue events', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'x' }];
    expect(applyEvent(items, { kind: EventKind.Working, working: true })).toBe(items);
    expect(applyEvent(items, { kind: EventKind.Queue, queue: [] })).toBe(items);
  });
});


describe('withFirst', () => {
  const agent: Item = { kind: ItemKind.Agent, text: 'ok' };

  it('puts the first message back when the host snapshot lacks it', () => {
    expect(withFirst([], 'hello')).toEqual([{ kind: ItemKind.User, text: 'hello' }]);
    expect(withFirst([agent], 'hello')).toEqual([{ kind: ItemKind.User, text: 'hello' }, agent]);
  });

  it('does not repeat a first message the snapshot already has', () => {
    const history: Item[] = [{ kind: ItemKind.User, text: 'hello' }, agent];
    expect(withFirst(history, 'hello')).toEqual(history);
  });

  it('leaves history alone for a chat opened from the list', () => {
    expect(withFirst([agent], null)).toEqual([agent]);
  });
});

describe('thoughts and plans', () => {
  it('grows one thought across deltas', () => {
    let items: Item[] = [];
    items = applyEvent(items, { kind: EventKind.Thinking, text: 'Let me ' });
    items = applyEvent(items, { kind: EventKind.Thinking, text: 'look' });
    expect(items).toEqual([{ kind: ItemKind.Thought, text: 'Let me look' }]);
  });

  it('keeps one plan and updates it in place', () => {
    let items: Item[] = [{ kind: ItemKind.User, text: 'go' }];
    items = applyEvent(items, { kind: EventKind.Planned, entries: [{ content: 'a', status: 'pending' }] });
    items = applyEvent(items, { kind: EventKind.Planned, entries: [{ content: 'a', status: 'completed' }] });
    expect(items.filter((item) => item.kind === ItemKind.Plan)).toEqual([{ kind: ItemKind.Plan, entries: [{ content: 'a', status: 'completed' }] }]);
  });

  it('drops the last error when the turn is retried', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'go' }, { kind: ItemKind.Error, text: 'boom' }];
    expect(applyEvent(items, { kind: EventKind.Retried })).toEqual([{ kind: ItemKind.User, text: 'go' }]);
  });
});
