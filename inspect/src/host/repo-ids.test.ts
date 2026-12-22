import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { saveFlow } from './flow-files';
import { type Flow } from './flow-record';
import { saveProposal } from './proposals/proposal-store';
import { type Proposal } from './proposals/proposal';
import { deleteRoutine, saveRoutine } from './routines/store';
import { isPlainName } from './plain-name';

const made: string[] = [];
const ESCAPES = ['../../package', '..', 'a/b', '../..'];

function project() {
  const root = mkdtempSync(join(tmpdir(), 'feega-ids-'));
  made.push(root);
  mkdirSync(join(root, '.feega'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{"name":"keep"}');
  writeFileSync(join(root, 'keep.json'), 'keep');

  return root;
}

const intact = (root: string) => readFileSync(join(root, 'package.json'), 'utf8') === '{"name":"keep"}';

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('a name read from a repository is one folder name', () => {
  it.each([...ESCAPES, ''])('isPlainName refuses "%s"', (name) => expect(isPlainName(name)).toBe(false));

  it('isPlainName accepts a plain slug', () => expect(isPlainName('hero-2')).toBe(true));

  it.each(ESCAPES)('a proposal with the id "%s" cannot write outside its folder', async (id) => {
    const root = project();
    const proposal = { id, agent: 'a', project: 'p', route: '/', line: '', variant: '', signal: 'x', state: 'ready', at: 'now' } as unknown as Proposal;

    await saveProposal(root, proposal).catch(() => undefined);

    expect(intact(root)).toBe(true);
  });

  it.each(ESCAPES)('a flow with the slug "%s" cannot write outside its folder', async (slug) => {
    const root = project();
    const flow = { name: 'x', slug, start: '/', viewport: { w: 1, h: 1 }, steps: [] } as unknown as Flow;

    await saveFlow(root, flow, []).catch(() => undefined);

    expect(intact(root)).toBe(true);
  });

  it('a routine id cannot reach a file outside its folder', async () => {
    const root = project();

    await deleteRoutine(root, '../../keep').catch(() => undefined);
    await saveRoutine(root, { id: '../../pwn' } as never).catch(() => undefined);

    expect(readFileSync(join(root, 'keep.json'), 'utf8')).toBe('keep');
    expect(() => readFileSync(join(root, 'pwn.json'))).toThrow();
  });
});
