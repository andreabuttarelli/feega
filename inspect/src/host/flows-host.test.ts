import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../messages';
import { flowsHost } from './flows-host';
import type { CachedSnap } from './flows-cache';
import { StepKind, newNote, type Flow } from './flow-record';

const flow: Flow = { name: 'F', slug: 'f', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'a'", src: null, rect: null, image: 'f/01.webp' }] };
let root = '';
afterEach(() => rm(root, { recursive: true, force: true }));

async function host(cacheDir?: string) {
  root = await mkdtemp(join(tmpdir(), 'flows-host-'));
  const posted: ViewMessage[] = [];

  return { posted, host: flowsHost({ root: () => root, post: (m) => void posted.push(m), cacheDir }) };
}

describe('flowsHost', () => {
  it('shows an empty canvas for a project with no flows', async () => {
    const { host: h, posted } = await host();

    await h.show();

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [], notes: [], swarm: null }]);
  });

  it('sends the swarm scenario the project keeps, as written', async () => {
    const { host: h, posted } = await host();
    await mkdir(join(root, '.feega'), { recursive: true });
    await writeFile(join(root, '.feega', 'swarm.json'), '{"personas":[]}');

    await h.show();

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [], notes: [], swarm: '{"personas":[]}' }]);
  });

  it('saves a flow and tells the view what is on disk now', async () => {
    const { host: h, posted } = await host();

    await h.save(flow, [{ path: 'f/01.webp', data: 'data:image/webp;base64,AAAA' }]);

    expect(posted).toEqual([{ kind: ToView.Flows, flows: [{ flow, images: { 'f/01.webp': 'data:image/webp;base64,AAAA' } }], notes: [], swarm: null }]);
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

  it('shows an empty cache when the platform keeps none', async () => {
    const { host: h, posted } = await host();

    await h.saveCache([]);
    await h.showCache();

    expect(posted).toEqual([{ kind: ToView.FlowsCache, entries: [] }]);
  });
});
