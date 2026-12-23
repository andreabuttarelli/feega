import { describe, expect, it } from 'vitest';
import { scanDesign } from '@feega/live-edit/design-system';
import { Kind } from '@feega/live-edit/token-import';
import { Styling } from '@feega/figma-components/emit-style';
import { extrasFile } from '@feega/figma-components/fixtures';
import { Framework } from '@feega/figma-components/import-plan';
import { Proposal } from '@feega/figma-components/match';
import { figmaHost, type ComponentsDeps, type FigmaApi } from './figma-import';
import type { Draft, ProjectView } from './figma-components';
import { EditOp, type FigmaView } from './figma-view';

const LINK = 'https://www.figma.com/design/AbC123xyz/x';
const ACTION = { file: 'src/components/Action.tsx', name: 'Action', path: '../Action', named: true, props: [{ key: 'intent', options: ['main', 'quiet'] }, { key: 'text' }] };
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const TOKENS = [
  { name: '--color-primary-500', kind: Kind.Color, value: '#ff0000' },
  { name: '--radius-md', kind: Kind.Radius, value: '8px' },
  { name: '--color-accent', kind: Kind.Color, value: '#00ff00' }
];
const items = scanDesign([{ path: 'a.css', text: '@theme {\n  --color-primary-500: #3b82f6;\n  --radius-md: 8px;\n}\n' }]);
const project: ProjectView = { tokens: [], existing: [ACTION], framework: Framework.React, styling: Styling.ScopedCss, directory: 'src/components/figma', publicDir: 'public' };
const served: ComponentsDeps['download'] = async () => ({ ok: true, bytes: PNG, extension: 'png' });

type Setup = { enabled?: boolean; project?: ProjectView | null; components?: FigmaApi['components'] };

function setup({ enabled = true, project: shown = project, components }: Setup = {}) {
  const asked: string[] = [];
  const written: { rows: { name: string }[]; drafts: Draft[] }[] = [];
  const views: FigmaView[] = [];
  const api: FigmaApi = {
    status: async () => ({ team: 'Acme', connected: true, connectedBy: 'Ada', canManage: true }),
    connect: async () => ({ redirectUrl: 'x' }),
    tokens: async () => ({ tokens: TOKENS, outcome: 'styles' }),
    components: components ?? (async (file) => (asked.push(file), { file: extrasFile(), variables: {}, images: { a1b2c3d4: 'https://figma.test/a1b2c3d4' } }))
  };
  const host = figmaHost({
    api,
    signedIn: async () => true,
    shown: (view) => void views.push(view),
    openExternal: () => undefined,
    scan: async () => items,
    write: async (rows, drafts) => (written.push({ rows, drafts }), { ok: true, count: rows.length, skipped: [] }),
    components: () => (enabled ? { project: async () => shown, stored: async () => ({}), download: served } : null)
  });

  return { host, views, written, asked, last: () => views[views.length - 1]! };
}

describe('the Figma import with components', () => {
  it('shows tokens and components on one screen after one file link', async () => {
    const { host, last } = setup();

    await host.diff(LINK);

    expect(last().rows).toHaveLength(3);
    expect(last().components?.rows.map((row) => row.name)).toEqual(['Action', 'Banner']);
  });

  it('does not read components while the flag is off', async () => {
    const { host, last, asked } = setup({ enabled: false });

    await host.diff(LINK);

    expect(asked).toEqual([]);
    expect(last().components).toBeUndefined();
  });

  it('says a project that is not React or Svelte cannot take components, and still offers the tokens', async () => {
    const { host, last } = setup({ project: null });

    await host.diff(LINK);

    expect(last().components?.unsupported).toBe('Figma components import into React and Svelte projects.');
    expect(last().rows).toHaveLength(3);
  });

  it('keeps the tokens when the components cannot be read', async () => {
    const { host, last } = setup({ components: async () => { throw new Error('figma_unavailable'); } });

    await host.diff(LINK);

    expect(last().rows).toHaveLength(3);
    expect(last().components?.error).toBe('Components could not be read from Figma. Try again in a minute.');
  });

  it('writes the chosen tokens and every component file as one write', async () => {
    const { host, written, last } = setup();
    await host.diff(LINK);
    await host.pick('9:1', { op: EditOp.Confirm });

    await host.apply(['--color-accent|']);

    expect(written).toHaveLength(1);
    expect(written[0]!.rows.map((row) => row.name)).toEqual(['--color-accent']);
    expect(written[0]!.drafts.map((draft) => draft.path)).toEqual(expect.arrayContaining(['src/components/figma/Banner.tsx', 'public/figma/a1b2c3d4.png', '.feega/figma-links.json']));
    expect(last().applied).toMatchObject({ count: 1, components: 2 });
  });

  it('writes nothing while a linked mapping waits for confirmation', async () => {
    const { host, written, last } = setup();
    await host.diff(LINK);

    await host.apply(['--color-accent|']);

    expect(written).toEqual([]);
    expect(last().error).toBe('Confirm the property mapping of each linked component first.');
  });

  it('components alone can be applied, and skipped ones write nothing', async () => {
    const { host, written } = setup();
    await host.diff(LINK);
    await host.pick('9:1', { op: EditOp.Choose, action: Proposal.Skip });

    await host.apply([]);

    expect(written).toHaveLength(1);
    expect(written[0]!.rows).toEqual([]);
    expect(written[0]!.drafts.some((draft) => draft.path.endsWith('Action.tsx'))).toBe(false);
    expect(written[0]!.drafts.some((draft) => draft.path.endsWith('Banner.tsx'))).toBe(true);
  });

  it('picking after a read shows the new choice and keeps the same screen', async () => {
    const { host, last } = setup();
    await host.diff(LINK);
    const stamp = last().stamp;

    await host.pick('9:1', { op: EditOp.Choose, action: Proposal.Add });

    expect(last().components?.rows.find((row) => row.id === '9:1')?.action).toBe(Proposal.Add);
    expect(last().stamp).toBe(stamp);
  });
});
