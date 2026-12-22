import { describe, expect, it } from 'vitest';
import { BlockKind, BlockSourceKind, parseDashboard } from './dashboard-spec';

const view = (blocks: unknown[]) => JSON.stringify({ title: 'Revenue', blocks });
const parsed = (blocks: unknown[]) => parseDashboard(view(blocks));
const problem = (blocks: unknown[]) => {
  const result = parsed(blocks);

  return result.ok ? null : result.problem;
};

const stripe = { kind: 'composio', tool: 'STRIPE_LIST_CHARGES', rows: '$.data[*]', refresh: 60 };

describe('real sources in a block', () => {
  it('takes composio, http and mcp sources', () => {
    const result = parsed([
      { kind: 'metric', agg: 'sum', field: 'amount', source: stripe },
      { kind: 'table', source: { kind: 'http', url: 'https://api.example.com/x', secrets: { authorization: { secret: 'EX', prefix: 'Bearer ' } } } },
      { kind: 'list', label: 'name', source: { kind: 'mcp', server: 'posthog', tool: 'query' } }
    ]);

    expect(result.ok && result.dashboard.blocks.map((b) => (b as { source: { kind: string } }).source.kind)).toEqual([BlockSourceKind.Composio, BlockSourceKind.Http, BlockSourceKind.Mcp]);
  });

  it('names the block when a source is wrong', () => {
    expect(problem([{ kind: 'metric', source: { kind: 'composio' } }])).toMatch(/blocks\[0\].source.tool must be the slug of a Composio tool/);
    expect(problem([{ kind: 'metric', source: { kind: 'http', url: 'http://api.example.com' } }])).toMatch(/blocks\[0\].source.url must be an https address/);
    expect(problem([{ kind: 'metric', source: { kind: 'http', url: 'https://api.example.com', headers: { a: 'b' } } }])).toMatch(/blocks\[0\].source.headers is not allowed/);
  });
});

describe('button', () => {
  it('reads a label and an action', () => {
    const result = parsed([{ kind: 'button', label: 'Sync', action: { kind: 'composio', tool: 'HUBSPOT_SYNC' } }]);

    expect(result.ok && result.dashboard.blocks[0]).toMatchObject({ kind: BlockKind.Button, label: 'Sync', action: { tool: 'HUBSPOT_SYNC', args: {} } });
  });

  it('needs a label and an action, and has no row to bind', () => {
    expect(problem([{ kind: 'button', action: { kind: 'composio', tool: 'T' } }])).toMatch(/blocks\[0\].label must be the text of the button/);
    expect(problem([{ kind: 'button', label: 'Go' }])).toMatch(/blocks\[0\].action must be an object/);
    expect(problem([{ kind: 'button', label: 'Go', action: { kind: 'composio', tool: 'T', args: { a: '{{row.id}}' } } }])).toMatch(/blocks\[0\].action uses \{\{row.id\}\}, but this block has no row/);
  });
});

describe('form', () => {
  const form = { kind: 'form', fields: [{ name: 'email', label: 'Email' }, { name: 'plan', type: 'number' }], submit: 'Invite', action: { kind: 'composio', tool: 'T', args: { to: '{{input.email}}' } } };

  it('reads fields and binds them to the action', () => {
    const result = parsed([form]);

    expect(result.ok && result.dashboard.blocks[0]).toMatchObject({ kind: BlockKind.Form, submit: 'Invite', fields: [{ name: 'email', label: 'Email', type: 'text' }, { name: 'plan', label: 'plan', type: 'number' }] });
  });

  it('needs fields and refuses a binding to a missing field', () => {
    expect(problem([{ ...form, fields: [] }])).toMatch(/blocks\[0\].fields needs at least one field/);
    expect(problem([{ ...form, fields: [{ name: 'a b' }] }])).toMatch(/blocks\[0\].fields\[0\].name must be a short word/);
    expect(problem([{ ...form, action: { kind: 'composio', tool: 'T', args: { to: '{{input.nope}}' } } }])).toMatch(/no field named "nope"/);
    expect(problem([{ ...form, fields: [{ name: 'email', type: 'file' }] }])).toMatch(/blocks\[0\].fields\[0\].type must be one of text, number/);
  });
});

describe('row actions on a table', () => {
  const table = { kind: 'table', source: stripe, rowActions: [{ label: 'Refund', action: { kind: 'composio', tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}' } } }] };

  it('reads them and lets the action use the row', () => {
    const result = parsed([table]);

    expect(result.ok && result.dashboard.blocks[0]).toMatchObject({ rowActions: [{ label: 'Refund', action: { tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}' } } }] });
  });

  it('names the action that is wrong', () => {
    expect(problem([{ ...table, rowActions: [{ action: { kind: 'composio', tool: 'T' } }] }])).toMatch(/blocks\[0\].rowActions\[0\].label must be the text of the button/);
    expect(problem([{ ...table, rowActions: 'x' }])).toMatch(/blocks\[0\].rowActions must be a list/);
    expect(problem([{ ...table, rowActions: [{ label: 'x', action: { kind: 'composio', tool: 'T', args: { a: '{{input.x}}' } } }] }])).toMatch(/blocks\[0\].rowActions\[0\].action uses \{\{input.x\}\}/);
  });
});
