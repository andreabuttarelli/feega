import { describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, cp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Framework } from '@feega/figma-components/import-plan';
import { Styling } from '@feega/figma-components/emit-style';
import { Routing } from '@feega/figma-components/page-files';
import { RootPage, type Draft, type ProjectView } from '../figma-components';
import { Into } from './apply';
import { designImport, DesignOp, type DesignDeps } from './host';
import { DesignKind } from './types';

const FIXTURE = join(__dirname, 'fixtures/studio.pen');
const PRICING_PAGE = 'src/routes/pricing/+page.svelte';

const project = (taken: string[], boards: string[] = []): ProjectView => ({ tokens: [], existing: [], framework: Framework.Svelte, styling: Styling.ScopedCss, directory: 'src/lib/components/figma', publicDir: 'static', pages: { routing: Routing.SvelteKit, routesDir: 'src/routes', taken, boards, root: RootPage.Yours } });

const depsFor = (root: string, write: DesignDeps['write']): DesignDeps => ({
  root: () => root,
  kept: join(root, '.kept'),
  figma: () => undefined,
  penpot: async () => ({}),
  project: async () => project([]),
  stored: async () => ({}),
  scan: async () => [],
  download: async () => ({ ok: false, reason: 'offline' }),
  read: async () => null,
  confirm: async () => true,
  plan: async (_rows, drafts) => drafts.map(({ path }) => ({ path, before: '' })),
  write
});

async function setup({ taken = ['pricing'], files = { [PRICING_PAGE]: '<h1>Old</h1>\n' } as Record<string, string>, agrees = true } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'feega-designs-'));
  await mkdir(join(root, 'design'));
  await cp(FIXTURE, join(root, 'design/studio.pen'));
  const write = vi.fn(async (_rows: unknown[], _drafts: Draft[]) => ({ ok: true as const, count: 0, skipped: [] }));
  const confirm = vi.fn(async (_asked: unknown[]) => agrees);
  const deps: DesignDeps = { ...depsFor(root, write), project: async () => project(taken), read: async (path) => (files[path] === undefined ? null : { text: files[path], base64: Buffer.from(files[path]).toString('base64') }), confirm };

  return { root, design: designImport(deps), write, confirm };
}

const pen = { source: DesignKind.Pencil, file: 'design/studio.pen' };

const written = (write: { mock: { calls: unknown[][] } }): Draft[] => write.mock.calls[0]![1] as Draft[];

describe('reading a .pen file', () => {
  it('lists every top level thing, small loose ones included', async () => {
    const { design } = await setup();

    const outline = await design.run(DesignOp.Outline, pen);

    expect((outline.items as { name: string; size: string }[]).map(({ name, size }) => `${name} ${size}`)).toEqual(['Pricing 1440x900', 'Quote card 280x160', 'Logo mark 64x64']);
    expect(JSON.stringify(outline)).toContain('Simple pricing');
  });

  it('lists the .pen files of the project when none is given', async () => {
    const { design } = await setup();

    expect(await design.run(DesignOp.Outline, { source: DesignKind.Pencil })).toEqual({ files: ['design/studio.pen'] });
  });

  it('reads variables as tokens', async () => {
    const { design } = await setup();

    const { tokens } = await design.run(DesignOp.Tokens, pen);

    expect(tokens).toContainEqual({ name: '--brand', kind: 'color', value: '#d9480f' });
    expect(tokens).toContainEqual({ name: '--radius-card', kind: 'radius', value: '16px' });
  });

  it('says plainly that an encrypted file cannot be read', async () => {
    const { root, design } = await setup();
    await writeFile(join(root, 'locked.pen'), '\u0000\u0001secret');

    const out = await design.run(DesignOp.Outline, { source: DesignKind.Pencil, file: 'locked.pen' });

    expect(out.error).toContain('cannot be read');
  });

  it('refuses a path outside the project', async () => {
    const { design } = await setup();

    expect((await design.run(DesignOp.Outline, { source: DesignKind.Pencil, file: '../other.pen' })).error).toContain('outside');
  });
});

describe('applying what Feego chose', () => {
  it('writes a new page, one shared board and chosen tokens in one write', async () => {
    const { design, write, confirm } = await setup({ taken: [], files: {} });

    const out = await design.run(DesignOp.Apply, {
      ...pen,
      items: [
        { id: 'pricing', into: Into.Page, route: '/pricing' },
        { id: 'quote-card', into: Into.Board, board: 'Pieces' },
        { id: 'mark', into: Into.Board, board: 'Pieces' }
      ],
      tokens: { add: ['--brand'] }
    });

    expect(out.error).toBeUndefined();
    expect(write).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledTimes(1);
    const paths = written(write).map((draft) => draft.path);
    expect(paths).toContain(PRICING_PAGE);
    expect(paths.filter((path) => path.endsWith('board.json'))).toEqual(['.feega/boards/pieces/board.json']);
    expect(write.mock.calls[0]![0]).toEqual([{ name: '--brand', value: '#d9480f', mode: undefined }]);
    expect(written(write).find((draft) => draft.path === PRICING_PAGE)!.content).toContain('Simple pricing');
  });

  it('never replaces a page unless it is an update', async () => {
    const { design, write } = await setup();

    const out = await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'pricing', into: Into.Page, route: '/pricing' }] });

    expect(out.error).toContain('already exists');
    expect(write).not.toHaveBeenCalled();
  });

  it('asks the person before an update replaces a page', async () => {
    const { design, write, confirm } = await setup();

    const out = await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'pricing', into: Into.Update, route: '/pricing' }] });

    expect(out.error).toBeUndefined();
    expect(confirm.mock.calls[0]![0]).toContainEqual(expect.objectContaining({ title: 'pricing', detail: PRICING_PAGE }));
    expect(written(write).map((draft) => draft.path)).toContain(PRICING_PAGE);
  });

  it('writes nothing when the person says no', async () => {
    const { design, write } = await setup({ agrees: false });

    const out = await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'pricing', into: Into.Update, route: '/pricing' }] });

    expect(out.error).toContain('did not agree');
    expect(write).not.toHaveBeenCalled();
  });

  it('refuses to update a page whose file it cannot find', async () => {
    const { design, write } = await setup({ files: {} });

    const out = await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'pricing', into: Into.Update, route: '/pricing' }] });

    expect(out.error).toContain('not in');
    expect(write).not.toHaveBeenCalled();
  });

  it('writes a component for a reusable piece', async () => {
    const { design, write } = await setup();

    const out = await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'mark', into: Into.Component }] });

    expect(out.error).toBeUndefined();
    expect(written(write).some((draft) => draft.path.startsWith('src/lib/components/pencil/'))).toBe(true);
  });
});

describe('the other sources', () => {
  const box = (width: number, height: number) => ({ x: 0, y: 0, width, height });
  const figmaFile = { document: { id: '0:0', name: 'Kit', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page 1', type: 'CANVAS', children: [{ id: '1:1', name: 'Sticker', type: 'FRAME', absoluteBoundingBox: box(64, 64), children: [{ id: '1:2', name: 'Word', type: 'TEXT', characters: 'Hi', absoluteBoundingBox: box(40, 20) }] }] }] } };

  it('lists a small Figma frame and puts it on a board', async () => {
    const { root, write } = await setup({ taken: [], files: {} });
    const design = designImport({ ...depsFor(root, write), figma: () => ({ components: async () => ({ file: figmaFile, variables: {}, images: {} }), tokens: async () => ({ tokens: [], outcome: 'ok' }) }) as never });
    const figma = { source: DesignKind.Figma, file: 'https://www.figma.com/design/abc/Kit' };

    expect(await design.run(DesignOp.Outline, figma)).toMatchObject({ items: [{ id: '1:1', size: '64x64' }] });
    expect((await design.run(DesignOp.Apply, { ...figma, items: [{ id: '1:1', into: Into.Board }] })).error).toBeUndefined();
    expect(written(write).map((draft) => draft.path)).toContain('.feega/boards/sticker/board.json');
  });

  it('lists a loose Penpot shape and puts it on a board', async () => {
    const zero = '00000000-0000-0000-0000-000000000000';
    const card = { id: 'card', name: 'Card', type: 'rect', x: 0, y: 0, width: 80, height: 40, selrect: box(80, 40), fills: [{ fillColor: '#ff0000' }] };
    const file = { name: 'Kit', data: { pages: ['p'], pagesIndex: { p: { name: 'Page', objects: { [zero]: { id: zero, type: 'frame', shapes: ['card'] }, card } } } } };
    const { root, write } = await setup({ taken: [], files: {} });
    const design = designImport({ ...depsFor(root, write), penpot: async () => file });
    const penpot = { source: DesignKind.Penpot, file: 'https://design.penpot.app/x' };

    expect(await design.run(DesignOp.Outline, penpot)).toMatchObject({ items: [{ id: 'card', size: '80x40' }] });
    expect((await design.run(DesignOp.Apply, { ...penpot, items: [{ id: 'card', into: Into.Board }] })).error).toBeUndefined();
    expect(written(write).map((draft) => draft.path)).toContain('.feega/boards/card/board.json');
  });
});

describe('boards', () => {
  const BOARD_JSON = '.feega/boards/quotes/board.json';
  const held = JSON.stringify({ title: 'Quotes', items: [{ id: 'frame-quote-card', kind: 'frame', x: 0, y: 0, w: 280, h: 160, author: 'Ada', source: 'frame-quote-card.svelte', name: 'Quote card' }] });

  it('asks before adding to an existing board and without covering what is there', async () => {
    const { root, write } = await setup();
    const confirm = vi.fn(async () => true);
    const design = designImport({ ...depsFor(root, write), confirm, project: async () => project([], ['quotes']), read: async (path) => (path === BOARD_JSON ? { text: held, base64: '' } : null) });

    const out = await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'quote-card', into: Into.Board, board: 'Quotes' }] });

    expect(out.error).toBeUndefined();
    expect(confirm).toHaveBeenCalledWith([expect.objectContaining({ detail: BOARD_JSON })]);
    const layout = JSON.parse(written(write).find((draft) => draft.path === BOARD_JSON)!.content) as { title: string; items: { id: string; source: string; y: number }[] };
    expect(layout.title).toBe('Quotes');
    expect(layout.items.map(({ source }) => source)).toEqual(['frame-quote-card.svelte', 'frame-quote-card-2.svelte']);
    expect(layout.items[1]!.y).toBeGreaterThan(160);
  });

  it('lists the boards the project has in the outline', async () => {
    const { root, write } = await setup();
    const design = designImport({ ...depsFor(root, write), project: async () => project([], ['quotes']), read: async () => ({ text: held, base64: '' }) });

    expect(await design.run(DesignOp.Outline, pen)).toMatchObject({ boards: ['Quotes'] });
  });

  it('gives a small loose item no device name', async () => {
    const { design, write } = await setup({ taken: [], files: {} });

    await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'quote-card', into: Into.Board }] });

    expect(written(write).map((draft) => draft.path)).toContain('.feega/boards/quote-card/frame-quote-card.svelte');
  });
});

describe('who a board item says it came from', () => {
  it('names the tool the design was read from', async () => {
    const { design, write } = await setup({ taken: [], files: {} });

    await design.run(DesignOp.Apply, { ...pen, items: [{ id: 'quote-card', into: Into.Board }] });

    const layout = written(write).find((draft) => draft.path.endsWith('board.json'))!.content;
    expect(layout).toContain('"author":"Pencil import"');
  });
});

