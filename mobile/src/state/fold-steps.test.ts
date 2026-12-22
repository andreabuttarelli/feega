import { describe, expect, it } from 'vitest';
import { ItemKind, ToolState, type Item } from '../transport/types';
import type { Row } from './detail';
import { foldSteps } from './fold-steps';

const tool = (id: string, parent: string | null = null): Row => ({ key: id, changes: null, item: { kind: ItemKind.Tool, tool: { id, title: id, state: ToolState.Done, kind: 'other', diffs: [], command: null, parent } } as Item });

const said: Row = { key: 'said', changes: null, item: { kind: ItemKind.Agent, text: 'hi' } };

describe('steps of a subagent under the step that started it', () => {
  const rows = [tool('task'), tool('read', 'task'), tool('grep', 'task'), said, tool('solo')];

  it('hides the steps and counts them on the parent', () => {
    const folded = foldSteps(rows, new Set());

    expect(folded.rows.map((row) => row.key)).toEqual(['task', 'said', 'solo']);
    expect(folded.steps).toEqual({ task: 2 });
  });

  it('shows them when the parent is open', () => {
    expect(foldSteps(rows, new Set(['task'])).rows.map((row) => row.key)).toEqual(['task', 'read', 'grep', 'said', 'solo']);
  });

  it('keeps a step whose parent is not in the chat', () => {
    expect(foldSteps([tool('orphan', 'missing')], new Set()).rows.map((row) => row.key)).toEqual(['orphan']);
  });

  it('opens one parent without opening another', () => {
    const two = [tool('a'), tool('a1', 'a'), tool('b'), tool('b1', 'b')];

    expect(foldSteps(two, new Set(['b'])).rows.map((row) => row.key)).toEqual(['a', 'b', 'b1']);
  });
});
