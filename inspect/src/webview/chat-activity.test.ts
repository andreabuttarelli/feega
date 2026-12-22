import { describe, expect, it } from 'vitest';
import { activityOf } from './chat-activity';
import { ToolStatus } from '../host/ai/agent-session';
import { ItemKind } from '../host/ai/transcript';

describe('activityOf', () => {
  it('shows Compacting conversation while a compact tool is running', () => {
    const label = activityOf([
      { kind: ItemKind.User, text: 'Continue', context: null },
      { kind: ItemKind.Tool, tool: { id: 'compact-1', title: 'Compacting conversation', kind: 'compact', status: ToolStatus.Running, diffs: [] } }
    ]);

    expect(label).toBe('Compacting conversation…');
  });

  it('falls back to Working once the compact tool is done', () => {
    const label = activityOf([
      { kind: ItemKind.User, text: 'Continue', context: null },
      { kind: ItemKind.Tool, tool: { id: 'compact-1', title: 'Compacting conversation', kind: 'compact', status: ToolStatus.Done, diffs: [] } }
    ]);

    expect(label).toBe('Working…');
  });

  it('says which tool a custom tool call is waiting on', () => {
    const label = activityOf([
      { kind: ItemKind.User, text: 'Plan', context: null },
      { kind: ItemKind.Tool, tool: { id: 't1', title: 'feega_boards', kind: 'other', status: ToolStatus.Running, diffs: [] } }
    ]);

    expect(label).toBe('Waiting for feega_boards…');
  });

  it('says it waits for the answer to a permission request', () => {
    const tool = { id: 't1', title: 'feega_boards', kind: 'other', status: ToolStatus.Pending, diffs: [] };
    const label = activityOf([
      { kind: ItemKind.User, text: 'Plan', context: null },
      { kind: ItemKind.Permission, id: '1', tool, options: [] }
    ]);

    expect(label).toBe('Waiting for your answer on feega_boards…');
  });
});
