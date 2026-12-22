import { describe, expect, it } from 'vitest';
import { ItemKind, ToolState, type Item } from '../transport/types';
import { changesAt } from './changes';

const tool = (id: string, state: ToolState, path: string, before: string | null, after: string): Item => ({
  kind: ItemKind.Tool,
  tool: { id, title: id, state, kind: 'edit', diffs: [{ path, before, after }], command: null, parent: null }
});

describe('changesAt', () => {
  it('puts the turn changes after its last item', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'go' }, tool('t1', ToolState.Done, 'a.ts', 'x', 'y'), { kind: ItemKind.Agent, text: 'done' }];

    expect([...changesAt(items).keys()]).toEqual([2]);
    expect(changesAt(items).get(2)).toHaveLength(1);
  });

  it('merges edits to one file and keeps the first before', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'go' }, tool('t1', ToolState.Done, 'a.ts', 'one', 'two'), tool('t2', ToolState.Done, 'a.ts', 'two', 'three')];

    expect(changesAt(items).get(2)).toEqual([{ path: 'a.ts', before: 'one', after: 'three' }]);
  });

  it('ignores failed tools', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'go' }, tool('t1', ToolState.Failed, 'a.ts', null, 'y')];

    expect(changesAt(items).size).toBe(0);
  });

  it('ignores an edit still waiting for an answer', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'go' }, tool('t1', ToolState.Running, 'a.ts', null, 'y')];

    expect(changesAt(items).size).toBe(0);
  });

  it('ends a turn at the next user message', () => {
    const items: Item[] = [{ kind: ItemKind.User, text: 'one' }, tool('t1', ToolState.Done, 'a.ts', null, 'y'), { kind: ItemKind.User, text: 'two' }, tool('t2', ToolState.Done, 'b.ts', null, 'z')];

    expect([...changesAt(items).keys()]).toEqual([1, 3]);
  });
});
