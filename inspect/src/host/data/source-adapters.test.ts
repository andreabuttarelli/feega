import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BlockSourceKind, Provider } from './dashboard-spec';
import { readAdapter } from './source-adapters';

async function project() {
  const root = await mkdtemp(join(tmpdir(), 'adapters-'));
  await mkdir(join(root, '.feega/flows/pics'), { recursive: true });
  await writeFile(join(root, '.feega/flows/pricing.json'), JSON.stringify({ name: 'Pricing', slug: 'pricing', start: '/pricing', audience: 'visitor', steps: [{ url: '/pricing', kind: 'open', label: 'Open /pricing', src: null }, { url: '/download', kind: 'click', label: 'Click download', src: 'a.svelte' }], findings: [{ step: 1, kind: 'dead-end', message: 'No way back', route: '/download' }] }));
  await writeFile(join(root, '.feega/flows/broken.json'), '{ nope');
  await writeFile(join(root, '.feega/flows/pics/a.png'), 'x');

  return root;
}

describe('flows adapter', () => {
  it('gives one row per step of every flow, and skips a file it cannot read', async () => {
    const rows = await readAdapter({ kind: BlockSourceKind.Flows }, { root: await project() });

    expect(rows).toEqual([
      { flow: 'Pricing', slug: 'pricing', start: '/pricing', audience: 'visitor', step: 1, kind: 'open', label: 'Open /pricing', url: '/pricing' },
      { flow: 'Pricing', slug: 'pricing', start: '/pricing', audience: 'visitor', step: 2, kind: 'click', label: 'Click download', url: '/download' }
    ]);
  });

  it('is empty when the project has no flows', async () => {
    expect(await readAdapter({ kind: BlockSourceKind.Flows }, { root: await mkdtemp(join(tmpdir(), 'empty-')) })).toEqual([]);
  });
});

describe('checks adapter', () => {
  it('gives one row per finding the agent made while walking a flow', async () => {
    const rows = await readAdapter({ kind: BlockSourceKind.Checks }, { root: await project() });

    expect(rows).toEqual([{ flow: 'Pricing', slug: 'pricing', step: 1, kind: 'dead-end', message: 'No way back', suggestion: '', route: '/download' }]);
  });
});

describe('analytics adapter', () => {
  const source = { kind: BlockSourceKind.Analytics as const, provider: Provider.Posthog, report: 'events' };

  it('says the provider has to be connected when no connector is wired', async () => {
    await expect(readAdapter(source, { root: '/nowhere' })).rejects.toThrow('PostHog is not connected. Connect it in the team integrations to read "events"');
  });

  it('reads the rows the connector returns', async () => {
    const rows = await readAdapter(source, { root: '/nowhere', analytics: async (s) => [{ day: '2026-12-20', report: s.report, n: 3 }] });

    expect(rows).toEqual([{ day: '2026-12-20', report: 'events', n: 3 }]);
  });
});

describe('remote adapters', () => {
  const remote = { read: async (source: { kind: string }) => [{ via: source.kind }] };

  it.each([BlockSourceKind.Composio, BlockSourceKind.Http, BlockSourceKind.Mcp])('hands a %s source to the remote reader', async (kind) => {
    const rows = await readAdapter({ kind, tool: 'T', url: 'https://x.test', server: 's' } as never, { root: '/nowhere', remote });

    expect(rows).toEqual([{ via: kind }]);
  });

  it('says connections are missing when no remote reader is wired', async () => {
    await expect(readAdapter({ kind: BlockSourceKind.Composio, tool: 'T' }, { root: '/nowhere' })).rejects.toThrow('Connections are not available here');
  });
});
