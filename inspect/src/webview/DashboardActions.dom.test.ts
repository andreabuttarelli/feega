import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardView from './DashboardView.svelte';
import { DEFAULT_CONTROLS } from '../host/data/dashboard-controls';
import { ResultKind, type BlockResult, type DashboardResult } from '../host/data/dashboard-run';
import { FieldType } from '../host/data/dashboard-spec';
import type { ActionNote, ActionPreview } from './dashboard-actions';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const result = (blocks: BlockResult[]): DashboardResult => ({ id: 'rev', title: 'Revenue', description: '', controls: null, state: DEFAULT_CONTROLS, options: {}, blocks, at: 0 });

type Extra = { preview?: ActionPreview | null; note?: ActionNote | null; functions?: DashboardResult['functions'] };

const handlers = () => ({ onact: vi.fn(), onenable: vi.fn(), onconfirm: vi.fn(), oncancel: vi.fn(), ondismiss: vi.fn(), onedit: vi.fn(), onapprove: vi.fn(), onviewsource: vi.fn() });

const show = (blocks: BlockResult[], extra: Extra = {}) => {
  const spies = handlers();
  mounted = mount(DashboardView, { target: document.body, props: { result: { ...result(blocks), ...(extra.functions && { functions: extra.functions }) }, onrefresh: () => undefined, preview: null, note: null, ...spies, ...extra } });
  flushSync();

  return spies;
};

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];

const table: BlockResult = { kind: ResultKind.Table, title: 'Charges', columns: ['id', 'amount'], rows: [{ id: 'ch_1', amount: 500 }, { id: 'ch_2', amount: 900 }], rowActions: ['Refund'], span: 12 };
const preview: ActionPreview = { token: 't1', id: 'rev', block: 0, label: 'Refund', target: 'Composio tool STRIPE_CREATE_REFUND', payload: { charge: 'ch_1' }, enabled: false };

describe('button', () => {
  it('asks the host to prepare the action of the block, never carrying a payload', () => {
    const { onact } = show([{ kind: ResultKind.Button, title: '', label: 'Sync', span: 3 }]);
    q('block-action').click();

    expect(onact).toHaveBeenCalledWith({ block: 0 });
  });
});

describe('form', () => {
  const form: BlockResult = { kind: ResultKind.Form, title: 'Invite', fields: [{ name: 'email', label: 'Email', type: FieldType.Text }, { name: 'seats', label: 'Seats', type: FieldType.Number }], submit: 'Send invite', span: 6 };

  it('sends what was typed, by field name', () => {
    const { onact } = show([form]);
    const [email, seats] = all('form-field') as HTMLInputElement[];
    email.value = 'a@b.co';
    email.dispatchEvent(new Event('input', { bubbles: true }));
    seats.value = '3';
    seats.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    q('form-submit').click();

    expect(onact).toHaveBeenCalledWith({ block: 0, input: { email: 'a@b.co', seats: '3' } });
    expect(q('form-submit').textContent).toContain('Send invite');
    expect(seats.type).toBe('number');
  });
});

describe('row actions', () => {
  it('puts a button on each row and sends the row by its position in the host rows', () => {
    const { onact } = show([table]);

    expect(all('row-action')).toHaveLength(2);
    all('row-action')[1].click();

    expect(onact).toHaveBeenCalledWith({ block: 0, rowAction: 0, row: 1 });
  });

  it('keeps the host position of a row after the table is sorted', () => {
    const { onact } = show([table]);
    all('table-head')[1].click();
    flushSync();
    all('table-head')[1].click();
    flushSync();
    const firstShown = all('row-action')[0];
    firstShown.click();

    expect(onact).toHaveBeenCalledWith({ block: 0, rowAction: 0, row: 0 });
  });

  it('has no action column on a table without actions', () => {
    show([{ ...table, rowActions: undefined }]);

    expect(all('row-action')).toHaveLength(0);
  });
});

describe('the confirmation', () => {
  it('shows the exact target and payload', () => {
    show([table], { preview });

    expect(q('action-target').textContent).toBe('Composio tool STRIPE_CREATE_REFUND');
    expect(JSON.parse(q('action-payload').textContent!)).toEqual({ charge: 'ch_1' });
  });

  it('offers to turn actions on first, and cannot run before that', () => {
    const { onenable, onconfirm } = show([table], { preview });

    expect(q('action-confirm')).toBeNull();
    q('action-enable').click();

    expect(onenable).toHaveBeenCalledWith('rev');
    expect(onconfirm).not.toHaveBeenCalled();
  });

  it('runs on the token once actions are on, and can be cancelled', () => {
    const { onconfirm, oncancel } = show([table], { preview: { ...preview, enabled: true } });

    expect(q('action-enable')).toBeNull();
    q('action-confirm').click();
    q('action-cancel').click();

    expect(onconfirm).toHaveBeenCalledWith('t1', false);
    expect(oncancel).toHaveBeenCalled();
  });
});

describe('the result note', () => {
  it('says what happened and can be dismissed', () => {
    const { ondismiss } = show([table], { note: { ok: false, message: 'already refunded' } });

    expect(q('action-note').textContent).toContain('already refunded');
    q('action-note-dismiss').click();

    expect(ondismiss).toHaveBeenCalled();
  });
});

const writable: BlockResult = {
  kind: ResultKind.Table,
  title: 'Notes',
  columns: ['id', 'title'],
  rows: [{ id: 1, title: 'First' }, { id: 2, title: '<img src=x onerror=alert(1)>' }],
  writable: { key: ['id'], columns: ['title'], ops: ['update', 'create', 'remove'] as never, types: { title: 'text' as never } },
  span: 12
};

describe('an approval is asked before any function runs', () => {
  const functions = { file: '.feega/views/notes.functions.ts', names: ['list', 'update'], reads: ['list'], key: 'k1', approved: false, writes: false };

  it('lists the functions and the file, opens the source, and approves only on a click', () => {
    const { onapprove, onviewsource } = show([writable], { functions });

    expect(all('fn-name').map((li) => li.textContent)).toEqual(['list reads data, runs without asking', 'update may change data, asks every time']);
    q('fn-source').click();
    expect(onviewsource).toHaveBeenCalledWith('.feega/views/notes.functions.ts');
    expect(onapprove).not.toHaveBeenCalled();
    q('fn-approve').click();
    expect(onapprove).toHaveBeenCalledWith('k1');
  });

  it('shows no banner once this version is approved', () => {
    show([writable], { functions: { ...functions, approved: true } });

    expect(q('fn-approval')).toBeNull();
  });
});

describe('editing a table that maps to functions', () => {
  it('edits a cell inline and sends the typed change, never the whole table', () => {
    const { onedit } = show([writable]);
    all('cell-editable')[0].click();
    flushSync();
    const input = q('cell-input') as HTMLInputElement;
    input.value = 'Renamed';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onedit).toHaveBeenCalledWith({ block: 0, op: 'update', row: 0, changes: { title: 'Renamed' } });
  });

  it('sends nothing when Escape cancels or the value did not change', () => {
    const { onedit } = show([writable]);
    all('cell-editable')[0].click();
    flushSync();
    q('cell-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    all('cell-editable')[0].click();
    flushSync();
    q('cell-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onedit).not.toHaveBeenCalled();
  });

  it('leaves the key column and the columns outside the allow-list as plain text', () => {
    show([writable]);

    expect(all('cell-editable')).toHaveLength(2);
  });

  it('deletes one row and adds one row, each as its own request', () => {
    const { onedit } = show([writable]);
    all('row-delete')[1].click();
    q('row-add').click();
    flushSync();
    const input = q('new-cell') as HTMLInputElement;
    input.value = 'Third';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    q('row-add-submit').click();

    expect(onedit.mock.calls.map(([request]) => request)).toEqual([{ block: 0, op: 'remove', row: 1 }, { block: 0, op: 'create', changes: { title: 'Third' } }]);
  });

  it('draws a cell that holds markup as text, never as markup', () => {
    show([writable]);

    expect(document.querySelector('img')).toBeNull();
    expect(all('cell-editable')[1].textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('offers do-not-ask-again in the confirmation of a function, and passes the tick with the token', () => {
    const { onconfirm } = show([writable], { preview: { ...preview, enabled: true, muteFn: 'update' } });
    (q('action-quiet') as HTMLInputElement).click();
    flushSync();
    q('action-confirm').click();

    expect(onconfirm).toHaveBeenCalledWith('t1', true);
  });
});

describe('columns drawn by their declared display', () => {
  const shaped = (display: Record<string, unknown>, columns: string[], rows: Record<string, unknown>[], writableColumns: string[] = [], types: Record<string, string> = {}): BlockResult =>
    ({ kind: ResultKind.Table, title: 'Tasks', columns, rows, display, ...(writableColumns.length && { writable: { key: ['id'], columns: writableColumns, ops: ['update'], types } }), span: 12 }) as unknown as BlockResult;

  const tasks = shaped(
    { status: { kind: 'enum', values: { open: { label: 'Open', color: 'green' } } }, done: { kind: 'boolean' }, price: { kind: 'currency', code: 'EUR' }, ref: { kind: 'link' }, owner: { kind: 'avatar' }, share: { kind: 'progress' } },
    ['id', 'status', 'done', 'price', 'ref', 'owner', 'share'],
    [{ id: 1, status: 'open', done: true, price: 12.5, ref: 'https://feega.app/a', owner: 'Ada Lovelace', share: 0.5 }]
  );

  it('draws chips, a check, a currency, a safe link, initials and a bar', () => {
    show([tasks]);

    expect(q('cell-chip').textContent).toBe('Open');
    expect(q('cell-chip').getAttribute('data-color')).toBe('green');
    expect(q('cell-check').getAttribute('data-on')).toBe('true');
    expect(document.body.textContent).toContain('€12.50');
    expect(q('cell-link').getAttribute('rel')).toBe('noopener noreferrer');
    expect(q('cell-avatar').textContent).toBe('AL');
    expect(q('cell-bar')).not.toBeNull();
  });

  it('opens a link through the host and never navigates the webview', () => {
    const onlink = vi.fn();
    mounted = mount(DashboardView, { target: document.body, props: { result: result([tasks]), onrefresh: () => undefined, preview: null, note: null, onlink } });
    flushSync();

    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    q('cell-link').dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(onlink).toHaveBeenCalledWith('https://feega.app/a');
  });

  it('draws a javascript link as text and markup as text', () => {
    show([shaped({ ref: { kind: 'link' }, note: { kind: 'badge' } }, ['id', 'ref', 'note'], [{ id: 1, ref: 'javascript:alert(1)', note: '<img src=x onerror=alert(1)>' }])]);

    expect(document.querySelector('a')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
    expect(q('cell-chip').textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('edits an enum through a select with only the declared values', () => {
    const block = shaped({ status: { kind: 'enum', values: { open: { color: 'green' }, closed: { color: 'gray' } } } }, ['id', 'status'], [{ id: 1, status: 'open' }], ['status']);
    const { onedit } = show([block]);
    all('cell-editable')[0].click();
    flushSync();
    const select = q('cell-select') as HTMLSelectElement;

    expect([...select.options].map((o) => o.value)).toEqual(['open', 'closed']);
    select.value = 'closed';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(onedit).toHaveBeenCalledWith({ block: 0, op: 'update', row: 0, changes: { status: 'closed' } });
  });

  it('edits a boolean with a toggle, a number with a number input and a date with a date input', () => {
    const { onedit } = show([shaped({ done: { kind: 'boolean' } }, ['id', 'done'], [{ id: 1, done: false }], ['done'])]);
    q('cell-toggle').click();

    expect(onedit).toHaveBeenCalledWith({ block: 0, op: 'update', row: 0, changes: { done: true } });
    document.body.innerHTML = '';

    show([shaped({ price: { kind: 'currency', code: 'EUR' } }, ['id', 'price'], [{ id: 1, price: 5 }], ['price'], { price: 'number' })]);
    all('cell-editable')[0].click();
    flushSync();
    expect((q('cell-input') as HTMLInputElement).type).toBe('number');
    document.body.innerHTML = '';

    show([shaped({ due: { kind: 'date' } }, ['id', 'due'], [{ id: 1, due: '2026-12-07' }], ['due'], { due: 'date' })]);
    all('cell-editable')[0].click();
    flushSync();
    expect((q('cell-input') as HTMLInputElement).type).toBe('date');
    expect((q('cell-input') as HTMLInputElement).value).toBe('2026-12-07');
  });
});

