import { describe, expect, it } from 'vitest';
import { BlockKind, BlockSourceKind, FieldType, type Block } from './dashboard-spec';
import { ResultKind, runDashboard } from './dashboard-run';
import { ActionKind } from './remote-spec';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const action = { kind: ActionKind.Composio, tool: 'T', args: {} } as const;
const source = { kind: BlockSourceKind.Collection, id: 'charges' } as const;

const run = (blocks: Block[]) => runDashboard('t', { title: 'T', description: '', controls: null, blocks }, { read: async () => [{ id: 'ch_1', amount: 500 }], readText: async () => '', now: () => NOW });

describe('action blocks in a run', () => {
  it('shows a button as its label, without its action', async () => {
    const result = await run([{ kind: BlockKind.Button, label: 'Sync', action }]);

    expect(result.blocks[0]).toEqual({ kind: ResultKind.Button, title: '', label: 'Sync', span: 3, ran: { rows: null, ms: 0 } });
  });

  it('shows a form as its fields and submit label', async () => {
    const result = await run([{ kind: BlockKind.Form, title: 'Invite', fields: [{ name: 'email', label: 'Email', type: FieldType.Text }], submit: 'Send', action }]);

    expect(result.blocks[0]).toEqual({ kind: ResultKind.Form, title: 'Invite', fields: [{ name: 'email', label: 'Email', type: 'text' }], submit: 'Send', span: 6, ran: { rows: null, ms: 0 } });
  });

  it('gives a table the labels of its row actions, never the actions', async () => {
    const result = await run([{ kind: BlockKind.Table, source, rowActions: [{ label: 'Refund', action }] }]);

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Table, rows: [{ id: 'ch_1', amount: 500 }], rowActions: ['Refund'] });
    expect(JSON.stringify(result)).not.toContain('"tool"');
  });

  it('leaves rowActions out of a table that has none', async () => {
    const result = await run([{ kind: BlockKind.Table, source }]);

    expect(result.blocks[0]).not.toHaveProperty('rowActions');
  });
});
