import { describe, expect, it } from 'vitest';
import { scanDesign } from '@feega/live-edit/design-system';
import { DiffAction, Kind } from '@feega/live-edit/token-import';
import { Styling } from '@feega/figma-components/emit-style';
import { Framework } from '@feega/figma-components/import-plan';
import { Routing } from '@feega/figma-components/page-files';
import { RootPage } from './figma-components';
import { readFileSync } from 'node:fs';
import { FigmaStep, figmaHost, type FigmaApi, type FigmaView } from './figma-import';

const SHEET = '@theme {\n  --color-primary-500: #3b82f6;\n  --radius-md: 8px;\n}\n';
const items = scanDesign([{ path: 'a.css', text: SHEET }]);

const TOKENS = [
  { name: '--color-primary-500', kind: Kind.Color, value: '#ff0000' },
  { name: '--radius-md', kind: Kind.Radius, value: '8px' },
  { name: '--color-accent', kind: Kind.Color, value: '#00ff00' }
];

const PROJECT = { tokens: [], existing: [], framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/lib/components/figma', publicDir: 'static', pages: { routing: Routing.SvelteKit, routesDir: 'src/routes', taken: [], boards: [], root: RootPage.Free } };

const COMPONENTS = () => ({ project: async () => PROJECT, stored: async () => ({}), download: async () => ({ ok: false as const, reason: 'offline' }) });

function setup(over: Partial<FigmaApi> = {}, signedIn = true, components?: () => ReturnType<typeof COMPONENTS>) {
  const views: FigmaView[] = [];
  const opened: string[] = [];
  const applied: { name: string; value: string }[][] = [];
  const api: FigmaApi = {
    status: async () => ({ team: 'Acme', connected: true, connectedBy: 'Ada', canManage: true }),
    connect: async () => ({ redirectUrl: 'https://connect.test/x' }),
    tokens: async () => ({ tokens: TOKENS, outcome: 'styles', note: 'Variables need Figma Enterprise, imported styles.' }),
    ...over
  };
  const host = figmaHost({
    api,
    signedIn: async () => signedIn,
    shown: (view) => void views.push(view),
    openExternal: (url) => void opened.push(url),
    scan: async () => items,
    components,
    write: async (rows) => {
      applied.push(rows);

      return { ok: true, count: rows.length, skipped: [] };
    }
  });

  return { host, views, opened, applied };
}

const limited = (retryAfter: number) => Object.assign(new Error('figma_rate_limited'), { retryAfter });

const last = (views: FigmaView[]) => views[views.length - 1];

const PASTE = readFileSync(new URL('./figma-paste/dashboard.fixture.html', import.meta.url), 'utf8');

describe('figmaHost paste', () => {
  it('reads a paste with no account, no connection and no call to the API', async () => {
    const calls: string[] = [];
    const { host, views } = setup({ status: async () => void calls.push('status') as never, tokens: async () => void calls.push('tokens') as never, components: async () => void calls.push('components') as never }, false, COMPONENTS);

    await host.paste(PASTE);

    expect(calls).toEqual([]);
    expect(last(views).step).toBe(FigmaStep.Diff);
    expect(last(views).rows!.some((row) => row.kind === Kind.Color)).toBe(true);
    expect(last(views).components?.screens?.map((screen) => screen.name)).toContain('Dashboard Info-graphics');
    expect(last(views).components?.rows.length).toBeGreaterThan(0);
  });

  it('reads a dropped .fig file the same way', async () => {
    const { host, views } = setup({}, false, COMPONENTS);
    const archive = PASTE.match(/\(figma\)([A-Za-z0-9+/=]+)\(\/figma\)/)![1]!;

    await host.file(archive);

    expect(last(views).step).toBe(FigmaStep.Diff);
    expect(last(views).components?.screens?.map((screen) => screen.name)).toContain('Dashboard Info-graphics');
  });

  it('says a file that is not a Figma file is not one', async () => {
    const { host, views } = setup({}, false, COMPONENTS);

    await host.file(Buffer.from('nope').toString('base64'));

    expect(last(views).error).toBe('That is not a Figma file. Save one from Figma with File, Save local copy.');
  });

  it('says what is not in a paste', async () => {
    const { host, views } = setup({}, false, COMPONENTS);

    await host.paste(PASTE);

    expect(last(views).note).toMatch(/variables/i);
  });

  it('says a copy that is not from Figma is not one', async () => {
    const { host, views } = setup({}, false, COMPONENTS);

    await host.paste('<p>just text</p>');

    expect(last(views).error).toBe('That is not a Figma copy. In Figma, select your screens, copy, then paste here.');
  });
});

describe('figmaHost', () => {
  it('asks to sign in when signed out, without gating anything else', async () => {
    const { host, views } = setup({}, false);

    await host.status();

    expect(last(views).step).toBe(FigmaStep.SignedOut);
  });

  it('offers to connect the team when Figma is not connected', async () => {
    const { host, views } = setup({ status: async () => ({ team: 'Acme', connected: false, connectedBy: null, canManage: true }) });

    await host.status();

    expect(last(views)).toMatchObject({ step: FigmaStep.Disconnected, team: 'Acme', canManage: true });
  });

  it('opens the Composio link to connect', async () => {
    const { host, opened } = setup();

    await host.connect();

    expect(opened).toEqual(['https://connect.test/x']);
  });

  it('shows who connected the team to a member who cannot connect', async () => {
    const { host, views } = setup({ status: async () => ({ team: 'Acme', connected: true, connectedBy: 'Ada', canManage: false }) });

    await host.status();

    expect(last(views)).toMatchObject({ step: FigmaStep.Connected, connectedBy: 'Ada', canManage: false });
  });

  it('turns a file link into the diff against the code', async () => {
    const { host, views } = setup();

    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    expect(last(views).step).toBe(FigmaStep.Diff);
    expect(last(views).rows?.map((r) => [r.name, r.action])).toEqual([
      ['--color-primary-500', DiffAction.Update],
      ['--radius-md', DiffAction.Skip],
      ['--color-accent', DiffAction.Add]
    ]);
    expect(last(views).note).toBe('Variables need Figma Enterprise, imported styles.');
  });

  it('shows tokens only, and applies them as before, when components are off', async () => {
    const { host, views, applied } = setup();
    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    expect(last(views).components).toBeUndefined();

    await host.apply(['--color-accent|']);

    expect(applied).toHaveLength(1);
    expect(last(views).applied).toMatchObject({ count: 1, arrived: [] });
    expect(last(views).applied?.pages).toBeUndefined();
    expect(last(views).applied?.boards).toBeUndefined();
  });

  it('writes only the selected rows of the diff it computed', async () => {
    const { host, applied, views } = setup();
    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    await host.apply(['--color-accent|']);

    expect(applied).toEqual([[{ name: '--color-accent', value: '#00ff00', mode: undefined }]]);
    expect(last(views).step).toBe(FigmaStep.Applied);
  });

  it('writes nothing for a key it never offered', async () => {
    const { host, applied } = setup();
    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    await host.apply(['--evil|']);

    expect(applied).toEqual([]);
  });

  it('goes back to connect when the server says the team has no connection', async () => {
    const { host, views } = setup({ tokens: async () => { throw new Error('not_connected'); } });

    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    expect(last(views).step).toBe(FigmaStep.Disconnected);
  });

  it('says Figma is limiting reads instead of asking to retry in a minute', async () => {
    const { host, views } = setup({ tokens: async () => { throw new Error('figma_rate_limited'); } });

    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    expect(last(views).error).toBe('Figma is limiting file reads for this account. Try again later.');
  });

  it('says how long to wait when Figma gives a wait time', async () => {
    const { host, views } = setup({ tokens: async () => { throw limited(90); } });

    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    expect(last(views).error).toBe('Figma is limiting file reads. Try again in 2 minutes.');
  });

  it('keeps the tokens already read when the components are limited', async () => {
    const { host, views } = setup({ components: async () => { throw limited(30); } }, true, COMPONENTS);

    await host.diff('https://www.figma.com/design/AbC123xyz/x');

    expect(last(views).rows?.length).toBeGreaterThan(0);
    expect(last(views).components?.error).toBe('Figma is limiting file reads. Try again in 30 seconds.');
  });

  it('says a bad link is not a Figma file', async () => {
    const { host, views } = setup({ tokens: async () => { throw new Error('bad_file_link'); } });

    await host.diff('nope');

    expect(last(views).error).toBe('That is not a Figma file link.');
  });
});
