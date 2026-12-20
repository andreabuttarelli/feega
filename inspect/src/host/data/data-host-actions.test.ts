import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import type { ActionsGate } from './action-host';
import { ResultKind } from './dashboard-run';
import { dataHost } from './data-host';
import type { RemotePorts } from './remote-ports';

const mrr = {
  title: 'Revenue',
  controls: null,
  blocks: [
    { kind: 'metric', title: 'MRR', agg: 'sum', field: 'amount', source: { kind: 'composio', tool: 'STRIPE_LIST_SUBSCRIPTIONS', rows: '$.data[*]', refresh: 600 } },
    { kind: 'table', title: 'Charges', source: { kind: 'composio', tool: 'STRIPE_LIST_CHARGES', rows: '$.data[*]' }, rowActions: [{ label: 'Refund', action: { kind: 'composio', tool: 'STRIPE_CREATE_REFUND', args: { charge: '{{row.id}}' } } }] }
  ]
};

async function rig() {
  const root = await mkdtemp(join(tmpdir(), 'real-'));
  await mkdir(join(root, '.feega/views'), { recursive: true });
  await writeFile(join(root, '.feega/views/revenue.json'), JSON.stringify(mrr));
  const posted: ViewMessage[] = [];
  const charges = [{ data: [{ id: 'ch_1', amount: 500 }] }, { data: [{ id: 'ch_1', amount: 0 }] }];
  const composio = vi.fn(async (tool: string) => (tool === 'STRIPE_LIST_CHARGES' ? charges.shift() ?? charges[0] : tool === 'STRIPE_LIST_SUBSCRIPTIONS' ? { data: [{ amount: 29 }, { amount: 49 }] } : { id: 're_1' }));
  const ports: RemotePorts = { composio, http: vi.fn() };
  const on = new Set<string>();
  const gate: ActionsGate = { enabled: (id) => on.has(id), enable: (id) => void on.add(id) };
  const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg: { run: vi.fn() } as never, http: vi.fn() as never, writes: async () => 'auto' as never, collections: async () => [], connections: { ports, gate } });
  const of = (kind: ToView) => posted.filter((m) => m.kind === kind) as unknown as Record<string, unknown>[];

  return { host, send: (m: object) => host.handle(m as never), posted, composio, of, root };
}

describe('real data in a dashboard', () => {
  it('reads blocks from a Composio tool through the team connection', async () => {
    const { send, of } = await rig();
    await send({ kind: ToHost.DashboardRun, id: 'revenue' });
    const blocks = (of(ToView.DashboardResult)[0].result as { blocks: Record<string, unknown>[] }).blocks;

    expect(blocks[0]).toMatchObject({ kind: ResultKind.Metric, value: 78 });
    expect(blocks[1]).toMatchObject({ kind: ResultKind.Table, rows: [{ id: 'ch_1', amount: 500 }], rowActions: ['Refund'] });
  });

  it('reads a source once for the refresh interval, however often the view is opened', async () => {
    const { send, composio } = await rig();
    await send({ kind: ToHost.DashboardRun, id: 'revenue' });
    await send({ kind: ToHost.DashboardRun, id: 'revenue' });

    expect(composio.mock.calls.filter(([tool]) => tool === 'STRIPE_LIST_SUBSCRIPTIONS')).toHaveLength(1);
  });

  it('turns a failed source into an error block and keeps the rest', async () => {
    const { send, of, composio } = await rig();
    composio.mockRejectedValueOnce(new Error('Stripe is not connected'));
    await send({ kind: ToHost.DashboardRun, id: 'revenue' });
    const blocks = (of(ToView.DashboardResult)[0].result as { blocks: Record<string, unknown>[] }).blocks;

    expect(blocks[0]).toMatchObject({ kind: ResultKind.Error, problem: 'STRIPE_LIST_SUBSCRIPTIONS failed: Stripe is not connected' });
    expect(blocks[1].kind).toBe(ResultKind.Table);
  });
});

describe('a row action, end to end', () => {
  it('previews, waits for the switch, runs, logs, and shows the new data', async () => {
    const { send, of, composio, root } = await rig();
    await send({ kind: ToHost.DashboardRun, id: 'revenue' });
    await send({ kind: ToHost.ActionPrepare, id: 'revenue', block: 1, rowAction: 0, row: 0 });
    const preview = of(ToView.ActionPreview)[0];

    expect(preview).toMatchObject({ target: 'Composio tool STRIPE_CREATE_REFUND', payload: { charge: 'ch_1' }, enabled: false });

    await send({ kind: ToHost.ActionEnable, id: 'revenue' });
    await send({ kind: ToHost.ActionConfirm, token: preview.token });

    expect(composio).toHaveBeenCalledWith('STRIPE_CREATE_REFUND', { charge: 'ch_1' });
    expect(of(ToView.ActionDone)[0]).toMatchObject({ ok: true });
    const results = of(ToView.DashboardResult).map((r) => (r.result as { blocks: Record<string, unknown>[] }).blocks[1]);
    expect(results.at(-1)).toMatchObject({ rows: [{ id: 'ch_1', amount: 0 }] });
    expect(await readFile(join(root, '.feega/views/revenue.log.jsonl'), 'utf8')).toContain('STRIPE_CREATE_REFUND');
  });

  it('keeps the log file out of the list of views', async () => {
    const { send, of, root } = await rig();
    await writeFile(join(root, '.feega/views/revenue.log.jsonl'), '{}\n');
    await send({ kind: ToHost.Dashboards });

    expect((of(ToView.DashboardList)[0].dashboards as { id: string }[]).map((d) => d.id)).toEqual(['revenue']);
  });
});
