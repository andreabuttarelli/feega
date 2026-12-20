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

type Extra = { preview?: ActionPreview | null; note?: ActionNote | null };

const handlers = () => ({ onact: vi.fn(), onenable: vi.fn(), onconfirm: vi.fn(), oncancel: vi.fn(), ondismiss: vi.fn() });

const show = (blocks: BlockResult[], extra: Extra = {}) => {
  const spies = handlers();
  mounted = mount(DashboardView, { target: document.body, props: { result: result(blocks), onrefresh: () => undefined, preview: null, note: null, ...spies, ...extra } });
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

    expect(onconfirm).toHaveBeenCalledWith('t1');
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
