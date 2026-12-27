import { PICTURE_DATA } from './test-picture';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToView, type ViewMessage } from '../messages';
import { flowsHost } from './flows-host';
import type { CachedSnap } from './flows-cache';
import { emptyFlowLayout } from './flow-layout-file';
import { FlowAudience, PictureStore, StepKind, serializeFlow, type Flow } from './flow-record';

const flow: Flow = { name: 'F', slug: 'f', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'a'", src: null, box: null, image: 'f/01.webp' }] };
const OPENING_BUDGET_BYTES = 256 * 1024;
let root = '';
afterEach(() => rm(root, { recursive: true, force: true }));

async function host(cacheDir?: string, bridgeDir?: () => string) {
  root = await mkdtemp(join(tmpdir(), 'flows-host-'));
  const posted: ViewMessage[] = [];

  return { posted, host: flowsHost({ root: () => root, post: (m) => void posted.push(m), replay: async () => ({ failure: null, error: null }), cacheDir, bridgeDir }) };
}

describe('flowsHost', () => {
  it('shows an empty canvas for a project with no flows', async () => {
    const { host: h, posted } = await host();

    await h.show();

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [], layout: emptyFlowLayout(), swarm: null, account: null }]);
  });

  it('sends the test account the project documents in its env example', async () => {
    const { host: h, posted } = await host();
    await writeFile(join(root, '.env.example'), 'TEST_USER_EMAIL=demo@example.com\nTEST_USER_PASSWORD=demo-password\n');

    await h.show();

    expect(posted[0]).toMatchObject({ kind: ToView.Flows, account: { email: 'demo@example.com', password: 'demo-password' } });
  });

  it('sends the swarm scenario the project keeps, as written', async () => {
    const { host: h, posted } = await host();
    await mkdir(join(root, '.feega'), { recursive: true });
    await writeFile(join(root, '.feega', 'swarm.json'), '{"personas":[]}');

    await h.show();

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [], layout: emptyFlowLayout(), swarm: '{"personas":[]}', account: null }]);
  });

  it('saves a flow and tells the view what is on disk now', async () => {
    const { host: h, posted } = await host();

    await h.save(flow, [{ path: 'f/01.webp', data: PICTURE_DATA }]);

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [{ flow: { ...flow, audience: FlowAudience.Human }, images: { 'f/01.webp': PICTURE_DATA } }], layout: emptyFlowLayout(), swarm: null, account: null }]);
  });

  it('hands the cached pictures to the view when the canvas asks', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'flows-host-cache-'));
    const { host: h, posted } = await host(cacheDir);
    const entry: CachedSnap = { key: '/::desktop', target: '/', files: [], snap: { url: 'data:image/png;base64,AA', height: 900, capped: false, target: '/' } };

    await h.saveCache([entry]);
    await h.showCache();

    expect(posted).toEqual([{ kind: ToView.FlowsCache, entries: [entry] }]);
    await rm(cacheDir, { recursive: true, force: true });
  });

  it('forgets cached pictures once the capture code in the bridge changes', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'flows-host-cache-'));
    const bridge = await mkdtemp(join(tmpdir(), 'flows-host-bridge-'));
    await writeFile(join(bridge, 'capture.js'), 'one');
    const { host: h, posted } = await host(cacheDir, () => bridge);
    const entry: CachedSnap = { key: '/::tablet', target: '/', files: [], snap: { url: 'data:image/png;base64,AA', height: 900, capped: false, target: '/' } };
    await h.saveCache([entry]);
    await writeFile(join(bridge, 'capture.js'), 'two');

    await h.showCache();

    expect(posted).toEqual([{ kind: ToView.FlowsCache, entries: [] }]);
    await rm(cacheDir, { recursive: true, force: true });
    await rm(bridge, { recursive: true, force: true });
  });

  it('shows an empty cache when the platform keeps none', async () => {
    const { host: h, posted } = await host();

    await h.saveCache([]);
    await h.showCache();

    expect(posted).toEqual([{ kind: ToView.FlowsCache, entries: [] }]);
  });

  it('shows a flow written on disk from outside, such as by an agent', async () => {
    const { host: h, posted } = await host();
    await mkdir(join(root, '.feega', 'flows'), { recursive: true });
    const watching = h.watch();

    const keepWriting = setInterval(() => void writeFile(join(root, '.feega', 'flows', 'f.json'), serializeFlow(flow)), 200);
    await vi.waitFor(() => expect(posted.some((m) => m.kind === ToView.Flows && m.flows.length === 1)).toBe(true), { timeout: 5000, interval: 100 });
    clearInterval(keepWriting);
    watching.dispose();
  });

  it('does not answer the layout the view just saved', async () => {
    const { host: h, posted } = await host();
    await mkdir(join(root, '.feega', 'flows'), { recursive: true });
    const watching = h.watch();

    await h.saveLayout(emptyFlowLayout());
    await new Promise((resolve) => setTimeout(resolve, 600));
    watching.dispose();

    expect(posted).toEqual([]);
  });
});

describe('flowsHost at opening', () => {
  const written = async () => {
    await mkdir(join(root, '.feega', 'flows'), { recursive: true });
    await writeFile(join(root, '.feega', 'flows', 'f.json'), serializeFlow({ ...flow, steps: [{ ...flow.steps[0], image: '' }] }));
  };
  const flowsOnly = (posted: ViewMessage[]) => posted.filter((m) => m.kind === ToView.Flows);

  it('posts nothing when the flows have not changed', async () => {
    const { host: h, posted } = await host();
    await written();

    await h.show();
    await h.showChanged();
    await h.showChanged();

    expect(flowsOnly(posted)).toHaveLength(1);
  });

  it('writes nothing in the project and posts a small message', async () => {
    const { host: h, posted } = await host();
    await written();
    const before = await readFile(join(root, '.feega', 'flows', 'f.json'), 'utf8');

    await h.show();

    expect(await readdir(join(root, '.feega', 'flows'))).toEqual(['f.json']);
    expect(await readFile(join(root, '.feega', 'flows', 'f.json'), 'utf8')).toBe(before);
    expect(JSON.stringify(posted[0]).length).toBeLessThan(OPENING_BUDGET_BYTES);
  });

  it('leaves the files of landing/ byte for byte as committed', async () => {
    const { host: h } = await host();
    await cp(join(__dirname, '../../../landing/.feega'), join(root, '.feega'), { recursive: true });
    const snapshot = async () => Object.fromEntries(await Promise.all((await readdir(join(root, '.feega'), { recursive: true })).map(async (name) => [name, (await readFile(join(root, '.feega', name)).catch(() => null))?.toString('base64') ?? null])));
    const before = await snapshot();

    await h.show();
    await h.showChanged();

    expect(await snapshot()).toEqual(before);
  });
});

describe('flowsHost cache pictures', () => {
  it('keeps a picture taken for the cache out of the repo and shows it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'flows-pics-'));
    const { host: h, posted } = await host(dir);
    await mkdir(join(root, '.feega', 'flows'), { recursive: true });
    await writeFile(join(root, '.feega', 'flows', 'f.json'), serializeFlow({ ...flow, steps: [{ ...flow.steps[0], image: '' }] }));
    const before = await readFile(join(root, '.feega', 'flows', 'f.json'), 'utf8');

    await h.save(flow, [{ path: 'f/01.webp', data: PICTURE_DATA }], PictureStore.Cache);

    expect(await readFile(join(root, '.feega', 'flows', 'f.json'), 'utf8')).toBe(before);
    expect(await readdir(join(root, '.feega', 'flows'))).toEqual(['f.json']);
    const shown = posted.filter((m) => m.kind === ToView.Flows).at(-1) as { flows: { images: Record<string, string> }[] };
    expect(Object.keys(shown.flows[0].images)).toEqual(['f/01.webp']);
    await rm(dir, { recursive: true, force: true });
  });

  it('does not bring back the cached box of a step whose element was lost', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'flows-pics-'));
    const first = await host(dir);
    await mkdir(join(root, '.feega', 'flows'), { recursive: true });
    await writeFile(join(root, '.feega', 'flows', 'f.json'), serializeFlow(flow));
    const image = [{ path: 'f/01.webp', data: PICTURE_DATA }];

    await first.host.save({ ...flow, steps: [{ ...flow.steps[0], box: { x: 0.1, y: 0.2, w: 0.3, h: 0.05 } }] }, image, PictureStore.Cache);
    await first.host.save({ ...flow, steps: [{ ...flow.steps[0], box: null, lost: true }] }, image, PictureStore.Cache);
    const posted: ViewMessage[] = [];
    await flowsHost({ root: () => root, post: (m) => void posted.push(m), replay: async () => ({ failure: null, error: null }), cacheDir: dir }).show();

    const shown = posted.filter((m) => m.kind === ToView.Flows).at(-1) as { flows: { flow: Flow }[] };
    expect(shown.flows[0].flow.steps[0]).toMatchObject({ box: null, lost: true });
    await rm(dir, { recursive: true, force: true });
  });

  it('keeps the element box of a cache picture for the next start, out of the repo', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'flows-pics-'));
    const box = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 };
    const first = await host(dir);
    await mkdir(join(root, '.feega', 'flows'), { recursive: true });
    await writeFile(join(root, '.feega', 'flows', 'f.json'), serializeFlow(flow));

    await first.host.save({ ...flow, steps: [{ ...flow.steps[0], box }] }, [{ path: 'f/01.webp', data: PICTURE_DATA }], PictureStore.Cache);
    const posted: ViewMessage[] = [];
    await flowsHost({ root: () => root, post: (m) => void posted.push(m), replay: async () => ({ failure: null, error: null }), cacheDir: dir }).show();

    const shown = posted.filter((m) => m.kind === ToView.Flows).at(-1) as { flows: { flow: Flow }[] };
    expect(shown.flows[0].flow.steps[0].box).toEqual(box);
    await rm(dir, { recursive: true, force: true });
  });
});
