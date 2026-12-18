import { PICTURE_DATA } from './test-picture';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToView, type ViewMessage } from '../messages';
import { flowsHost } from './flows-host';
import type { CachedSnap } from './flows-cache';
import { emptyFlowLayout } from './flow-layout-file';
import { StepKind, newNote, serializeFlow, type Flow } from './flow-record';

const flow: Flow = { name: 'F', slug: 'f', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'a'", src: null, rect: null, image: 'f/01.webp' }] };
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

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [], notes: [], layout: emptyFlowLayout(), swarm: null, account: null }]);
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

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [], notes: [], layout: emptyFlowLayout(), swarm: '{"personas":[]}', account: null }]);
  });

  it('saves a flow and tells the view what is on disk now', async () => {
    const { host: h, posted } = await host();

    await h.save(flow, [{ path: 'f/01.webp', data: PICTURE_DATA }]);

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [{ flow, images: { 'f/01.webp': PICTURE_DATA } }], notes: [], layout: emptyFlowLayout(), swarm: null, account: null }]);
  });

  it('keeps notes for the next time', async () => {
    const { host: h, posted } = await host();

    await h.saveNotes([newNote('n1', { x: 1, y: 1 })]);
    await h.show();

    expect((posted[0] as { notes: unknown[] }).notes).toHaveLength(1);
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
