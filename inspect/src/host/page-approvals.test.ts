import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApprovalState, pageApprovals } from './page-approvals';

function setup(dir = mkdtempSync(join(tmpdir(), 'approvals-'))) {
  const files: Record<string, string> = { 'src/Home.tsx': 'a', 'src/Hero.tsx': 'b' };
  let clock = Date.parse('2026-12-28T10:00:00Z');
  const open = () => pageApprovals({ now: () => clock, file: join(dir, 'page-approvals.json'), fingerprint: async () => ({ ...files }) });

  return { dir, files, open, tick: (ms: number) => (clock += ms) };
}

describe('pageApprovals', () => {
  it('records who approved a page and when', async () => {
    const { open } = setup();
    const approvals = open();
    await approvals.approve('guest:1', 'Ana', '/', 'src/Home.tsx');

    expect(await approvals.list()).toEqual([{ route: '/', state: ApprovalState.Approved, by: 'Ana', at: '2026-12-28T10:00:00.000Z', changed: [] }]);
  });

  it('moves back to review when a file of the page changes and says which', async () => {
    const { open, files } = setup();
    const approvals = open();
    await approvals.approve('guest:1', 'Ana', '/', 'src/Home.tsx');
    files['src/Hero.tsx'] = 'changed';

    expect(await approvals.list()).toMatchObject([{ route: '/', state: ApprovalState.Review, changed: ['src/Hero.tsx'] }]);
  });

  it('lets only the person who approved withdraw it', async () => {
    const { open } = setup();
    const approvals = open();
    await approvals.approve('guest:1', 'Ana', '/', 'src/Home.tsx');

    expect(await approvals.withdraw('guest:2', '/')).toBe(false);
    expect(await approvals.withdraw('guest:1', '/')).toBe(true);
    expect(await approvals.list()).toEqual([]);
  });

  it('is still there after a restart', async () => {
    const { open } = setup();
    const first = open();
    await first.approve('guest:1', 'Ana', '/pricing', 'src/Pricing.tsx');
    await first.flush();

    expect((await open().list()).map((a) => [a.route, a.by])).toEqual([['/pricing', 'Ana']]);
  });
});
