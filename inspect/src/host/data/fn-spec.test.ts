import { describe, expect, it } from 'vitest';
import { parseDashboard } from './dashboard-spec';
import { argsProblem, parseFunctions } from './fn-spec';
import { planEdit } from './table-edit';
import { FnOp } from './fn-spec';

const view = (blocks: unknown[], functions?: unknown) => JSON.stringify({ title: 'Notes', blocks, ...(functions !== undefined && { functions }) });
const problem = (blocks: unknown[], functions?: unknown) => {
  const parsed = parseDashboard(view(blocks, functions));

  return parsed.ok ? null : parsed.problem;
};

describe('functions in a view spec', () => {
  it('takes { fn: "list" } as the source of a table and a writable map of its columns', () => {
    const parsed = parseDashboard(view([{ kind: 'table', source: { fn: 'list' }, writable: { key: ['id'], columns: ['title'], ops: ['update', 'create', 'remove'] } }]));

    expect(parsed.ok && parsed.dashboard.blocks[0]).toMatchObject({ source: { kind: 'fn', fn: 'list' }, writable: { key: ['id'], columns: ['title'], ops: ['update', 'create', 'remove'] } });
  });

  it('lets a table load only from list or a function declared as read', () => {
    expect(problem([{ kind: 'table', source: { fn: 'remove' } }])).toMatch(/Only read functions load data/);
    expect(problem([{ kind: 'table', source: { fn: 'search' } }], { read: ['search'] })).toBeNull();
  });

  it('wires a button, a form and a row action to a function with a payload', () => {
    const parsed = parseDashboard(
      view([
        { kind: 'button', label: 'Sync', action: { fn: 'sync', payload: { full: true } } },
        { kind: 'form', fields: [{ name: 'email' }], submit: 'Invite', action: { fn: 'invite', payload: { to: '{{input.email}}' } } },
        { kind: 'table', source: { fn: 'list' }, rowActions: [{ label: 'Archive', action: { fn: 'archive', payload: { id: '{{row.id}}' } } }] }
      ])
    );

    expect(parsed.ok && parsed.dashboard.blocks.map((b) => (b as { action?: unknown }).action ?? (b as { rowActions: { action: unknown }[] }).rowActions[0].action)).toEqual([
      { kind: 'fn', fn: 'sync', args: [{ full: true }] },
      { kind: 'fn', fn: 'invite', args: [{ to: '{{input.email}}' }] },
      { kind: 'fn', fn: 'archive', args: [{ id: '{{row.id}}' }] }
    ]);
  });

  it('never lets a function skip the confirmation by saying it is safe', () => {
    expect(problem([{ kind: 'button', label: 'Go', action: { fn: 'drop', safe: 'read' } }])).toMatch(/safe is not allowed on a function/);
  });

  it('refuses a binding the block cannot fill, and a bad function name', () => {
    expect(problem([{ kind: 'button', label: 'Go', action: { fn: 'x', payload: { a: '{{row.id}}' } } }])).toMatch(/but this block has no row/);
    expect(problem([{ kind: 'button', label: 'Go', action: { fn: '../evil' } }])).toMatch(/must be the name of a function/);
    expect(problem([{ kind: 'button', label: 'Go', action: { fn: '__proto__' } }])).toMatch(/must be the name of a function/);
  });

  it('keeps writable for a table that reads from a function, and the key out of the editable columns', () => {
    expect(problem([{ kind: 'table', source: { kind: 'file', path: 'a.csv', format: 'csv' }, writable: { key: ['id'], columns: ['t'] } }])).toMatch(/needs a source that calls a function/);
    expect(problem([{ kind: 'table', source: { fn: 'list' }, writable: { key: ['id'], columns: ['id', 't'] } }])).toMatch(/A key is never edited/);
    expect(problem([{ kind: 'table', source: { fn: 'list' }, writable: { columns: ['t'] } }])).toMatch(/writable.key must name the key columns/);
    expect(problem([{ kind: 'table', source: { fn: 'list' }, writable: { key: ['id'], columns: ['t'], ops: ['truncate'] } }])).toMatch(/writable.ops must list/);
  });

  it('keeps the functions file inside the repository', () => {
    expect(parseFunctions({ file: '../../x.ts' })).toMatchObject({ ok: false });
    expect(parseFunctions({ file: '.feega/views/a.sh' })).toMatchObject({ ok: false });
    expect(parseFunctions({ file: '.feega/views/a.functions.ts', read: ['search'] })).toMatchObject({ ok: true, value: { read: ['search'] } });
  });
});

describe('the declared input shape', () => {
  const config = { read: [], args: { update: ['object', 'object'], ping: ['string'] } } as never;

  it('checks the count and the type of each input', () => {
    expect(argsProblem(config, 'update', [{}, {}])).toBeNull();
    expect(argsProblem(config, 'update', [{}])).toBe('update takes 2 inputs, it got 1');
    expect(argsProblem(config, 'ping', [1])).toBe('Input 1 of ping must be string');
    expect(argsProblem(config, 'other', [1])).toBeNull();
  });
});

describe('a cell edit, an added row and a deleted row', () => {
  const writable = { key: ['id'], columns: ['title', 'published'], ops: [FnOp.Update, FnOp.Create, FnOp.Remove] };
  const row = { id: 7, title: 'Hi', published: false };

  it('call update(key, patch), create(row) and remove(key), one row each', () => {
    expect(planEdit(writable, { op: FnOp.Update, changes: { published: true } }, row).action).toMatchObject({ fn: 'update', args: [{ id: 7 }, { published: true }] });
    expect(planEdit(writable, { op: FnOp.Create, changes: { title: 'New' } }, undefined).action).toMatchObject({ fn: 'create', args: [{ title: 'New' }] });
    expect(planEdit(writable, { op: FnOp.Remove }, row).action).toMatchObject({ fn: 'remove', args: [{ id: 7 }] });
  });

  it('refuses a row without its key, and an operation the table did not declare', () => {
    expect(() => planEdit(writable, { op: FnOp.Update, changes: { title: 'x' } }, { title: 'Hi' })).toThrow('The row has no value for the key "id"');
    expect(() => planEdit({ ...writable, ops: [FnOp.Update] }, { op: FnOp.Remove }, row)).toThrow('This table does not allow to remove rows');
  });
});
