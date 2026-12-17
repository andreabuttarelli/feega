import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { overridesOf } from '../../../../packages/source-map/src/variants-store';
import { ProposalState } from './proposal';
import { listProposals } from './proposal-store';
import { WriteRoute, chatProposals, routeOf } from './chat-route';

const HERO = 'src/Hero.svelte';

function project(supported = true) {
  const root = mkdtempSync(join(tmpdir(), 'chat-route-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, HERO), '<h1>Hi</h1>\n');
  let n = 0;
  const route = chatProposals({ root: () => root, route: () => '/', supported: () => supported, newId: () => `p${++n}`, now: () => '2026-12-17T10:00:00.000Z' });

  return { root, route };
}

describe('chat edit routing', () => {
  it('sends UI files to proposals and the rest straight to source', () => {
    expect(routeOf('src/Hero.svelte')).toBe(WriteRoute.Propose);
    expect(routeOf('src/app.css')).toBe(WriteRoute.Propose);
    expect(routeOf('package.json')).toBe(WriteRoute.Direct);
    expect(routeOf('src/server.ts')).toBe(WriteRoute.Direct);
  });

  it('un edit della chat su un file UI diventa una proposta e non tocca il sorgente', async () => {
    const { root, route } = project();
    const out = await route.write('chat', 'Designer', HERO, '<h1>Bold</h1>\n');

    expect(out).toBe(WriteRoute.Propose);
    expect(readFileSync(join(root, HERO), 'utf8')).toBe('<h1>Hi</h1>\n');
    const [proposal] = await listProposals(root);
    expect(proposal).toMatchObject({ agent: 'Designer', route: '/', state: ProposalState.Ready, line: 'Edited Hero.svelte' });
    expect(await overridesOf(root, proposal.variant)).toEqual([HERO]);
  });

  it('i file dello stesso turno finiscono nella stessa proposta', async () => {
    const { root, route } = project();
    await route.write('chat', 'Designer', HERO, 'a');
    await route.write('chat', 'Designer', 'src/app.css', 'b');

    const found = await listProposals(root);
    expect(found).toHaveLength(1);
    expect(found[0].line).toBe('Edited 2 files');
  });

  it('un nuovo turno apre una nuova proposta', async () => {
    const { root, route } = project();
    await route.write('chat', 'Designer', HERO, 'a');
    route.settle('chat');
    await route.write('chat', 'Designer', HERO, 'b');

    expect(await listProposals(root)).toHaveLength(2);
  });

  it('un file non UI passa diretto e senza proposta', async () => {
    const { root, route } = project();

    expect(await route.write('chat', 'Designer', 'package.json', '{}')).toBe(WriteRoute.Direct);
    expect(await listProposals(root)).toHaveLength(0);
  });

  it('senza supporto alle varianti scrive diretto', async () => {
    const { route } = project(false);

    expect(await route.write('chat', 'Designer', HERO, 'a')).toBe(WriteRoute.Direct);
  });
});
