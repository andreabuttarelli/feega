import { describe, expect, it } from 'vitest';
import { ItemKind, ToolState, type Item } from '../transport/types';
import { ChatDetail, detailOf, shown } from './detail';

const tool: Item = { kind: ItemKind.Tool, tool: { id: 't', title: 'Edit a.ts', state: ToolState.Done, kind: 'edit', diffs: [{ path: 'a.ts', before: null, after: 'x' }], command: null, parent: null } };
const thought: Item = { kind: ItemKind.Thought, text: 'hmm' };
const plan: Item = { kind: ItemKind.Plan, entries: [{ content: 'one', status: 'pending' }] };
const agent: Item = { kind: ItemKind.Agent, text: 'hi' };
const items: Item[] = [{ kind: ItemKind.User, text: 'go' }, thought, plan, tool, agent];

describe('detailOf', () => {
  it('falls back to Conversation', () => {
    expect(detailOf('nonsense')).toBe(ChatDetail.Conversation);
    expect(detailOf('full')).toBe(ChatDetail.Full);
  });
});

describe('shown', () => {
  it('Conversation hides tools, thoughts and plans', () => {
    expect(shown(items, ChatDetail.Conversation).map((row) => row.item.kind)).toEqual([ItemKind.User, ItemKind.Agent]);
  });

  it('Steps shows tool rows and plans but no thoughts', () => {
    expect(shown(items, ChatDetail.Steps).map((row) => row.item.kind)).toEqual([ItemKind.User, ItemKind.Plan, ItemKind.Tool, ItemKind.Agent]);
  });

  it('Full shows everything', () => {
    expect(shown(items, ChatDetail.Full)).toHaveLength(5);
  });

  it('Conversation carries the changed files on the last row of the turn', () => {
    expect(shown(items, ChatDetail.Conversation).at(-1)?.changes).toHaveLength(1);
    expect(shown(items, ChatDetail.Steps).every((row) => row.changes === null)).toBe(true);
  });
});
