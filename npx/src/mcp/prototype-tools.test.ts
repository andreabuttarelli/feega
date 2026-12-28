import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlan, discardVariant, listVariants } from '../../../packages/source-map/src/variants-store';
import { proposalInbox } from '../../../inspect/src/host/proposals/inbox';
import { listProposals } from '../../../inspect/src/host/proposals/proposal-store';
import { prototypeTools } from './prototype-tools';

const PAGE = 'src/routes/+page.svelte';
const BEFORE = '<h1>Now</h1>\r\n<p>é</p>';

function project() {
  const root = mkdtempSync(join(tmpdir(), 'prototype-'));
  mkdirSync(join(root, 'src/routes'), { recursive: true });
  writeFileSync(join(root, PAGE), BEFORE);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { svelte: '5', '@sveltejs/kit': '2' } }));
  const tools = prototypeTools(async () => ({}), root);
  const call = async (name: string, input: Record<string, unknown>) => (await tools[`feega_prototype_${name}`].run(input as never)) as any;
  const inbox = proposalInbox(() => root, {
    has: async (id) => (await listVariants(root)).some((one) => one.id === id),
    apply: async (id) => {
      const plan = await applyPlan(root, id);
      if (!plan.ok) {
        return { ok: false, reason: plan.conflicts.join() };
      }
      plan.changes.forEach((change) => writeFileSync(join(root, change.path), change.after));
      await discardVariant(root, id);

      return { ok: true };
    },
    discard: (id) => discardVariant(root, id)
  });
  const page = () => readFileSync(join(root, PAGE), 'utf8');

  return { root, call, inbox, page };
}

describe('feega_prototype', () => {
  it('shows directions next to the live page, brings one in, leaves the others ready and undoes byte for byte', async () => {
    const { root, call, inbox, page } = project();
    const { prototype } = await call('start', { title: 'Home ideas', route: '/' });
    const bold = await call('add', { prototype, name: 'Bold', idea: 'One big line' });
    const calm = await call('add', { prototype, name: 'Calm', idea: 'More air' });
    const states = async () => (await call('list', { prototype })).prototypes[0].directions.map((one: any) => [one.name, one.state, one.source.kind]);

    expect(await states()).toEqual([['Now', 'ready', 'page'], ['Bold', 'empty', 'variant'], ['Calm', 'empty', 'variant']]);
    await expect(call('ready', { prototype, direction: bold.direction })).rejects.toThrow('Nothing is written');

    await call('write', { prototype, direction: bold.direction, file: PAGE, content: '<h1>Bold</h1>' });
    expect((await states())[1]).toEqual(['Bold', 'drawing', 'variant']);
    await call('ready', { prototype, direction: bold.direction });
    await call('ready', { prototype, direction: bold.direction });
    await call('write', { prototype, direction: calm.direction, file: PAGE, content: '<h1>Calm</h1>' });
    await call('ready', { prototype, direction: calm.direction });

    const offered = await listProposals(root);
    expect(offered.map(({ ask, name, line, state }) => ({ ask, name, line, state }))).toEqual([
      { ask: prototype, name: 'Bold', line: 'One big line', state: 'ready' },
      { ask: prototype, name: 'Calm', line: 'More air', state: 'ready' }
    ]);
    expect(page()).toBe(BEFORE);

    expect(await inbox.accept(offered[0].id)).toEqual({ ok: true });
    expect(page()).toBe('<h1>Bold</h1>');
    expect((await inbox.ready()).map((one) => one.name)).toEqual(['Calm']);

    expect(await inbox.undo(offered[0].id)).toEqual({ ok: true });
    expect(page()).toBe(BEFORE);
    expect((await inbox.ready()).map((one) => one.name)).toEqual(['Bold', 'Calm']);
  });

  it('keeps the reason of a broken direction until it is written again', async () => {
    const { call } = project();
    const { prototype } = await call('start', { title: 'Poster ideas' });
    const { direction } = await call('add', { prototype, name: 'Poster', idea: 'Type only', kind: 'frame', w: 1080, h: 1350 });
    const read = async () => (await call('list', { prototype })).prototypes[0].directions[0];

    await call('broken', { prototype, direction, reason: 'The font is missing' });
    expect(await read()).toMatchObject({ state: 'broken', reason: 'The font is missing', source: { kind: 'frame' } });

    await call('write', { prototype, direction, content: '<div style="width: 1080px; height: 1350px"><h1>Type</h1></div>' });
    expect(await read()).toMatchObject({ state: 'drawing', idea: 'Type only' });
    expect((await read()).reason).toBeUndefined();
  });
});
