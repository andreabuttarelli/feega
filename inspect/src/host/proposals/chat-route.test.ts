import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FindingKind } from '@feega/live-edit/turn-findings';
import { overrideOf } from '../../../../packages/source-map/src/variants-store';
import { chatProposals, WriteRoute } from './chat-route';
import { listProposals } from './proposal-store';

const FILE = 'src/Page.svelte';
const ON_DISK = '<style>\n.a { padding: 16px; }\n</style>\n';
const PROPOSED = '<style>\n.a { padding: 17px; }\n</style>\n';
const invented = { kind: FindingKind.Scale, file: FILE, line: 2, col: 15, literal: '17px', text: '17px', context: '.a { padding: 17px; }', replacement: 'var(--spacing-4)', message: '17px' };

async function proposed() {
  const root = await mkdtemp(join(tmpdir(), 'chat-route-'));
  await mkdir(join(root, 'src'));
  await writeFile(join(root, FILE), ON_DISK);
  let ids = 0;
  const proposals = chatProposals({ root: () => root, route: () => '/', supported: () => true, newId: () => `p${++ids}`, now: () => 'now' });
  await proposals.write('chat', 'Claude', FILE, PROPOSED);
  const settled = await proposals.settle('chat');
  const only = async () => (await listProposals(root))[0]!;

  return { root, proposals, settled, only };
}

describe('chatProposals and the design check', () => {
  it('says what the turn proposed', async () => {
    const { settled } = await proposed();

    expect(settled).toEqual({ proposal: 'p1', changes: [{ path: FILE, before: ON_DISK, after: PROPOSED }] });
  });

  it('keeps writing into the same proposal and reads it back after resume', async () => {
    const { root, proposals } = await proposed();

    await proposals.resume('chat', 'p1');
    expect(await proposals.read('chat', FILE)).toBe(PROPOSED);
    await proposals.write('chat', 'Claude', FILE, ON_DISK);

    expect((await listProposals(root)).map((p) => p.id)).toEqual(['p1']);
  });

  it('keeps the explanation and changes the value anyway on request', async () => {
    const { root, proposals, only } = await proposed();

    await proposals.explain('p1', [invented], 'The extra pixel aligns the icon.');
    expect((await only()).check).toEqual({ findings: [invented], why: 'The extra pixel aligns the icon.' });
    expect(await proposals.fix('p1')).toEqual({ ok: true });

    expect(await overrideOf(root, (await only()).variant, FILE)).toContain('padding: var(--spacing-4);');
    expect((await only()).check).toBeUndefined();
    expect(await readFile(join(root, FILE), 'utf8')).toBe(ON_DISK);
  });
});

it('keeps the chat that asked for the change, so the phone can show the card there', async () => {
  const root = await mkdtemp(join(tmpdir(), 'chat-route-'));
  const proposals = chatProposals({ root: () => root, route: () => '/', supported: () => true, newId: () => 'p1', now: () => '2026-12-28T10:00:00.000Z' });

  await proposals.write('c1', 'Designer', 'src/Hero.svelte', '<h1>Bold</h1>\n');

  expect((await listProposals(root)).map((proposal) => proposal.chat)).toEqual(['c1']);
});

it('keeps a proposal in the folder where it started when the person looks at another one', async () => {
  const [project, other] = await Promise.all([mkdtemp(join(tmpdir(), 'chat-route-')), mkdtemp(join(tmpdir(), 'chat-route-'))]);
  await mkdir(join(project, 'src'));
  await writeFile(join(project, FILE), ON_DISK);
  const proposals = chatProposals({ root: () => other, route: () => '/', supported: () => true, newId: () => 'p1', now: () => 'now' });

  await proposals.write('chat', 'Claude', FILE, PROPOSED, project);

  expect(await proposals.read('chat', FILE)).toBe(PROPOSED);
  expect(await proposals.settle('chat')).toMatchObject({ changes: [{ before: ON_DISK, after: PROPOSED }] });
  expect(await listProposals(project)).toHaveLength(1);
  expect(await listProposals(other)).toEqual([]);
});

it('still proposes when the other version is starting up at the first write', async () => {
  const [project, other] = await Promise.all([mkdtemp(join(tmpdir(), 'chat-route-')), mkdtemp(join(tmpdir(), 'chat-route-'))]);
  const screen = { root: project, route: '/pricing', supported: true };
  const proposals = chatProposals({ root: () => screen.root, route: () => screen.route, supported: () => screen.supported, newId: () => 'p1', now: () => 'now' });
  proposals.begin('chat');
  Object.assign(screen, { root: other, route: '/', supported: false });

  expect(await proposals.write('chat', 'Claude', FILE, PROPOSED, project)).toBe(WriteRoute.Propose);
  expect((await listProposals(project))[0]).toMatchObject({ route: '/pricing' });
});
