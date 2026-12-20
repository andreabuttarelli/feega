import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { actionHost, type ActionsGate } from './action-host';
import { ResultKind, type DashboardResult } from './dashboard-run';
import { fnHost } from './fn-host';
import { memoryFnGate } from './fn-gate';
import type { RemotePorts } from './remote-ports';

const KEY = 'sk_live_abcdef123456';

const view = {
  title: 'Revenue',
  blocks: [
    { kind: 'table', source: { kind: 'composio', tool: 'STRIPE_LIST_CHARGES', rows: '$.data[*]' }, rowActions: [{ label: 'Refund', action: { kind: 'composio', tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}', amount: '{{row.amount}}' } } }] },
    { kind: 'button', label: 'Check', action: { kind: 'http', method: 'GET', url: 'https://api.example.com/ping', safe: 'read', secrets: { authorization: { secret: 'API_KEY', prefix: 'Bearer ' } } } },
    { kind: 'form', fields: [{ name: 'email' }, { name: 'seats', type: 'number' }], submit: 'Invite', action: { kind: 'composio', tool: 'HUBSPOT_INVITE', args: { email: '{{input.email}}', seats: '{{input.seats}}' } } },
    { kind: 'button', label: 'Danger', action: { kind: 'composio', tool: 'STRIPE_DELETE', args: {} } }
  ],
  actionsEnabled: true,
  enabled: true
};

const result = (): DashboardResult => ({ id: 'rev', title: 'Revenue', description: '', controls: null, state: {} as never, options: {}, at: 0, blocks: [{ kind: ResultKind.Table, title: '', columns: ['id', 'amount'], rows: [{ id: 'ch_1', amount: 500 }, { id: 'ch_2', amount: 900 }], rowActions: ['Refund'], span: 12 }] });

async function setup(ports: Partial<RemotePorts> = {}) {
  const root = await mkdtemp(join(tmpdir(), 'actions-'));
  await mkdir(join(root, '.feega/views'), { recursive: true });
  await writeFile(join(root, '.feega/views/rev.json'), JSON.stringify(view));
  await writeFile(join(root, '.env'), `API_KEY=${KEY}\n`);
  const posted: ViewMessage[] = [];
  const turnedOn = new Set<string>();
  const gate: ActionsGate = { enabled: (id) => turnedOn.has(id), enable: (id) => void turnedOn.add(id) };
  const refresh = vi.fn(async () => undefined);
  const clear = vi.fn();
  const full = { http: vi.fn(async () => ({ status: 200, text: '{"pong":true}' })), composio: vi.fn(async () => ({ id: 're_1' })), ...ports } as RemotePorts;
  const host = actionHost({ root: () => root, post: (m) => void posted.push(m), ports: full, gate, fns: fnHost({ root: () => root, gate: memoryFnGate(), runner: vi.fn() }), last: () => result(), refresh, forget: clear, now: () => Date.parse('2026-12-20T12:00:00Z') });
  const of = (kind: ToView) => posted.filter((m) => m.kind === kind) as never[] as Record<string, unknown>[];
  const log = () => readFile(join(root, '.feega/views/rev.log.jsonl'), 'utf8').catch(() => '');

  return { host, posted, of, gate, refresh, clear, ports: full, log, root };
}

const refund = { kind: ToHost.ActionPrepare as const, id: 'rev', block: 0, rowAction: 0, row: 0 };

describe('prepare', () => {
  it('shows the exact target and payload, built from the host rows, and calls nothing', async () => {
    const { host, of, ports } = await setup();
    await host.handle(refund);

    expect(of(ToView.ActionPreview)[0]).toMatchObject({ id: 'rev', label: 'Refund', target: 'Composio tool STRIPE_CREATE_REFUND', payload: { charge: 'ch_1', amount: 500 }, enabled: false });
    expect(ports.composio).not.toHaveBeenCalled();
  });

  it('ignores a flag the view file sets to turn actions on', async () => {
    const { host, of } = await setup();
    await host.handle(refund);

    expect(of(ToView.ActionPreview)[0].enabled).toBe(false);
  });

  it('explains a row or action that is not there', async () => {
    const { host, of } = await setup();
    await host.handle({ ...refund, row: 9 });
    await host.handle({ ...refund, rowAction: 4 });
    await host.handle({ ...refund, block: 9 });

    expect(of(ToView.ActionDone).map((d) => d.message)).toEqual(['That row is no longer there. Refresh the view', 'That action is no longer in the view', 'That block is no longer in the view']);
  });

  it('asks for every field of a form and turns numbers into numbers', async () => {
    const { host, of } = await setup();
    await host.handle({ kind: ToHost.ActionPrepare, id: 'rev', block: 2, input: { email: 'a@b.co', seats: '' } });
    await host.handle({ kind: ToHost.ActionPrepare, id: 'rev', block: 2, input: { email: 'a@b.co', seats: '3' } });

    expect(of(ToView.ActionDone)[0].message).toBe('Fill in seats');
    expect(of(ToView.ActionPreview)[0]).toMatchObject({ payload: { email: 'a@b.co', seats: 3 } });
  });
});

describe('confirm', () => {
  it('refuses to run while actions are off for the view', async () => {
    const { host, of, ports, log } = await setup();
    await host.handle(refund);
    await host.handle({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token as string });

    expect(of(ToView.ActionDone)[0]).toMatchObject({ ok: false, message: 'Actions are off for this view. Turn them on to run this' });
    expect(ports.composio).not.toHaveBeenCalled();
    expect(await log()).toBe('');
  });

  it('runs once enabled, logs it, and refreshes the view with a clean cache', async () => {
    const { host, of, ports, log, refresh, clear } = await setup();
    await host.handle(refund);
    await host.handle({ kind: ToHost.ActionEnable, id: 'rev' });
    await host.handle({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token as string });

    expect(ports.composio).toHaveBeenCalledWith('STRIPE_CREATE_REFUND', { charge: 'ch_1', amount: 500 });
    expect(of(ToView.ActionDone)[0]).toMatchObject({ id: 'rev', block: 0, ok: true, message: 'Done' });
    expect(clear).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledWith('rev');
    expect(JSON.parse((await log()).trim())).toMatchObject({ target: 'Composio tool STRIPE_CREATE_REFUND', payload: { charge: 'ch_1', amount: 500 }, ok: true });
  });

  it('turning actions on shows the same preview again, now enabled', async () => {
    const { host, of } = await setup();
    await host.handle(refund);
    await host.handle({ kind: ToHost.ActionEnable, id: 'rev' });

    expect(of(ToView.ActionPreview).map((p) => p.enabled)).toEqual([false, true]);
    expect(of(ToView.ActionPreview)[1].token).toBe(of(ToView.ActionPreview)[0].token);
  });

  it('runs a token only once', async () => {
    const { host, of, ports } = await setup();
    await host.handle(refund);
    await host.handle({ kind: ToHost.ActionEnable, id: 'rev' });
    const token = of(ToView.ActionPreview)[0].token as string;
    await host.handle({ kind: ToHost.ActionConfirm, token });
    await host.handle({ kind: ToHost.ActionConfirm, token });

    expect(ports.composio).toHaveBeenCalledTimes(1);
    expect(of(ToView.ActionDone)[1].message).toBe('That confirmation expired. Click the action again');
  });

  it('reports a failed run and logs it without refreshing', async () => {
    const { host, of, refresh, log } = await setup({
      composio: async () => {
        throw new Error('already refunded');
      }
    });
    await host.handle(refund);
    await host.handle({ kind: ToHost.ActionEnable, id: 'rev' });
    await host.handle({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token as string });

    expect(of(ToView.ActionDone)[0]).toMatchObject({ ok: false, message: 'STRIPE_CREATE_REFUND failed: already refunded' });
    expect(refresh).not.toHaveBeenCalled();
    expect(JSON.parse((await log()).trim())).toMatchObject({ ok: false });
  });
});

describe('safe read', () => {
  it('runs without a dialog or the switch, and keeps the secret out of the log', async () => {
    const { host, of, ports, log } = await setup();
    await host.handle({ kind: ToHost.ActionPrepare, id: 'rev', block: 1 });

    expect(of(ToView.ActionPreview)).toHaveLength(0);
    expect(ports.http).toHaveBeenCalledWith({ url: 'https://api.example.com/ping', method: 'GET', headers: { authorization: `Bearer ${KEY}` } });
    expect(of(ToView.ActionDone)[0]).toMatchObject({ ok: true });
    expect(await log()).not.toContain(KEY);
  });
});

describe('8 and 9. composio and mcp actions share the gate, the confirmation, the log and the rate limit', () => {
  const danger = { kind: ToHost.ActionPrepare as const, id: 'rev', block: 3 };

  async function run(host: Awaited<ReturnType<typeof setup>>['host'], of: Awaited<ReturnType<typeof setup>>['of'], actor?: { id: string; owner: boolean }) {
    await host.handle(danger, actor);
    await host.handle({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token as string }, actor);
  }

  it('refuses the 31st change of a view inside a minute, with a clear message, and runs nothing for it', async () => {
    const { host, of, ports } = await setup();
    await host.handle({ kind: ToHost.ActionEnable, id: 'rev' });
    for (let one = 0; one < 31; one += 1) {
      await run(host, of);
    }

    expect(ports.composio).toHaveBeenCalledTimes(30);
    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false, message: 'Too many changes: 30 a minute for this view. Wait a moment and try again' });
  });

  it('does not count a safe read against the limit', async () => {
    const { host, of, ports } = await setup();
    for (let one = 0; one < 40; one += 1) {
      await host.handle({ kind: ToHost.ActionPrepare, id: 'rev', block: 1 });
    }

    expect(ports.http).toHaveBeenCalledTimes(40);
    expect(of(ToView.ActionDone).every((done) => done.ok === true)).toBe(true);
  });

  it('logs who confirmed it', async () => {
    const { host, of, log } = await setup();
    const teammate = { id: 'u2', owner: false };
    await host.handle({ kind: ToHost.ActionEnable, id: 'rev' });
    await run(host, of, teammate);

    expect(JSON.parse((await log()).trim())).toMatchObject({ actor: 'u2', target: 'Composio tool STRIPE_DELETE', ok: true });
  });

  it('does not let a teammate turn actions on', async () => {
    const { host, of, gate } = await setup();
    await host.handle({ kind: ToHost.ActionEnable, id: 'rev' }, { id: 'u2', owner: false });

    expect(gate.enabled('rev')).toBe(false);
    expect(of(ToView.ActionDone)[0]).toMatchObject({ ok: false, message: 'Only the owner of this editor can approve or turn on actions' });
  });
});
