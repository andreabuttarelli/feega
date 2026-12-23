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

  it('names in one line the fonts that are neither Google nor installed here', async () => {
    const text = (id: string, family: string) => ({ id, name: id, type: 'TEXT', characters: 'Hi', style: { fontFamily: family, fontWeight: 400, fontSize: 14 } });
    const document = { id: '0:0', name: 'Doc', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: [text('1:1', 'Wanted Sans'), text('1:2', 'Inter'), text('1:3', 'SF Pro')] }] };
    const { host, views } = setup({ components: async () => ({ file: { document }, variables: {}, images: {} }) as never }, true, COMPONENTS);

    await host.diff('key');

    expect(last(views).note).toContain('Fonts not found: Wanted Sans, SF Pro. Use Inter instead.');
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

  describe('pictures', () => {
    const HEX = '0102030405060708090a0b0c0d0e0f1011121314';
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const guid = (localID: number) => ({ sessionID: 1, localID });
    const message = {
      meta: {},
      blobs: [],
      nodes: [
        { guid: guid(0), type: 'DOCUMENT' },
        { guid: guid(1), type: 'CANVAS', parentIndex: { guid: guid(0), position: '!' } },
        { guid: guid(2), type: 'FRAME', name: 'Home', size: { x: 1440, y: 900 }, transform: { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 }, parentIndex: { guid: guid(1), position: '!' } },
        { guid: guid(3), type: 'RECTANGLE', name: 'Hero', size: { x: 320, y: 180 }, transform: { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 }, fillPaints: [{ type: 'IMAGE', image: { hash: Array.from({ length: 20 }, (_, at) => at + 1), name: 'hero.png' } }], parentIndex: { guid: guid(2), position: '!' } }
      ]
    } as never;

    it('asks for each picture by its name when the copy has no bytes', async () => {
      const { host, views } = setup({}, false, COMPONENTS);

      await host.fromMessage(message, 'unreadable');

      expect(last(views).components?.images.failed).toEqual([{ layer: 'Hero', reason: 'add this picture: hero.png' }]);
    });

    it('takes the pictures it is given from a .fig file by hash', async () => {
      const { host, views } = setup({}, false, COMPONENTS);

      await host.fromMessage(message, 'unreadable', new Map([[HEX, PNG]]));

      expect(last(views).components?.images).toMatchObject({ saved: 1, failed: [] });
    });

    it('matches dropped files to pictures by name, whatever the extension or case', async () => {
      const { host, views } = setup({}, false, COMPONENTS);
      await host.fromMessage(message, 'unreadable');

      await host.pictures([{ name: 'Hero.JPG', base64: PNG.toString('base64') }]);

      expect(last(views).components?.images).toMatchObject({ saved: 1, failed: [] });
    });

    it('says so when no dropped file matches', async () => {
      const { host, views } = setup({}, false, COMPONENTS);
      await host.fromMessage(message, 'unreadable');

      await host.pictures([{ name: 'other.png', base64: PNG.toString('base64') }]);

      expect(last(views).error).toBe('No dropped file matches a picture: hero.png.');
    });

    it('ignores a dropped file that is not a picture', async () => {
      const { host, views } = setup({}, false, COMPONENTS);
      await host.fromMessage(message, 'unreadable');

      await host.pictures([{ name: 'hero.png', base64: Buffer.from('not an image').toString('base64') }]);

      expect(last(views).components?.images.saved).toBe(0);
    });
  });
});
