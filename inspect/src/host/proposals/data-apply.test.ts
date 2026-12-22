import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyDataProposal, hashOfFile } from './data-apply';
import { ProposalState, type Proposal, type ProposedFile } from './proposal';

const VIEW = '.feega/views/q4.json';

function project(existing: string | null) {
  const root = mkdtempSync(join(tmpdir(), 'data-apply-'));
  mkdirSync(join(root, '.feega/views'), { recursive: true });
  if (existing !== null) {
    writeFileSync(join(root, VIEW), existing);
  }

  return root;
}

const proposal = (files: ProposedFile[]): Proposal => ({ id: 'p1', agent: 'agent', project: 'site', route: '/', line: 'x', variant: '', signal: { kind: 'page-update', fingerprint: 'k' }, state: ProposalState.Ready, at: '2026-12-22T10:00:00.000Z', data: { finding: 'page-update', view: 'q4', files } });

describe('accepting a data proposal', () => {
  it('writes over the file it began from', async () => {
    const root = project('old\n');

    const out = await applyDataProposal(root, proposal([{ path: VIEW, content: 'new\n', base: hashOfFile('old\n') }]));

    expect(out).toEqual({ ok: true });
    expect(readFileSync(join(root, VIEW), 'utf8')).toBe('new\n');
  });

  it('refuses to overwrite a file the user changed since', async () => {
    const root = project('mine\n');

    const out = await applyDataProposal(root, proposal([{ path: VIEW, content: 'new\n', base: hashOfFile('old\n') }]));

    expect(out).toMatchObject({ ok: false, reason: expect.stringContaining(VIEW) });
    expect(readFileSync(join(root, VIEW), 'utf8')).toBe('mine\n');
  });

  it('writes a new view when nothing is there', async () => {
    const root = project(null);

    expect(await applyDataProposal(root, proposal([{ path: VIEW, content: 'new\n', base: null }]))).toEqual({ ok: true });
  });

  it('refuses a new view when one appeared meanwhile', async () => {
    const root = project('mine\n');

    expect(await applyDataProposal(root, proposal([{ path: VIEW, content: 'new\n', base: null }]))).toMatchObject({ ok: false });
  });

  it('a proposal saved before bases were kept never overwrites an existing file', async () => {
    const root = project('mine\n');

    expect(await applyDataProposal(root, proposal([{ path: VIEW, content: 'new\n' }]))).toMatchObject({ ok: false });
    expect(readFileSync(join(root, VIEW), 'utf8')).toBe('mine\n');
  });

  it('writes nothing at all when one of its files is refused', async () => {
    const root = project('mine\n');
    const other = '.feega/views/other.json';

    const out = await applyDataProposal(root, proposal([{ path: other, content: 'x', base: null }, { path: VIEW, content: 'new\n', base: hashOfFile('old\n') }]));

    expect(out.ok).toBe(false);
    expect(() => readFileSync(join(root, other))).toThrow();
  });
});
