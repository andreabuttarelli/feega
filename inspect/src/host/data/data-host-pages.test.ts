import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { Decision } from '../content/publish-policy';
import { dataHost } from './data-host';
import type { PageShareApi } from './page-share';

const VIEWS = '.feega/views';
const HTML = '<!doctype html><html><body>Snapshot</body></html>';

async function project(files: Record<string, unknown>) {
  const root = await mkdtemp(join(tmpdir(), 'page-host-'));
  for (const [name, body] of Object.entries(files)) {
    await mkdir(join(root, name, '..'), { recursive: true });
    await writeFile(join(root, name), typeof body === 'string' ? body : JSON.stringify(body));
  }

  return root;
}

function rig(root: string, api?: PageShareApi) {
  const posted: ViewMessage[] = [];
  const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg: { run: async () => ({ rows: [], count: 0 }) }, http: async () => ({ status: 200, text: '[]' }), writes: async () => Decision.Auto, collections: async () => [], pageShares: api });
  const send = (m: HostMessage | (HostMessage & { by: { userId: string; name: string } })) => host.handle(m as never);

  return { send, posted };
}

const fakeApi = () => {
  const calls: { published: { title: string; html: string }[]; revoked: string[] } = { published: [], revoked: [] };
  const api: PageShareApi = {
    publish: async (input) => (calls.published.push(input), { id: 'share-1', url: 'https://oh.feega.app/v/secret' }),
    revoke: async (id) => void calls.revoked.push(id)
  };

  return { api, calls };
};

const files = {
  [`${VIEWS}/q4.json`]: { kind: 'page', title: 'Q4 report', blocks: [{ kind: 'markdown', text: '# Q4' }] },
  [`${VIEWS}/plain.json`]: { title: 'Plain', blocks: [{ kind: 'markdown', text: 'x' }] }
};

const lastResult = (posted: ViewMessage[]) => (posted.filter((m) => m.kind === ToView.DashboardResult).at(-1) as Extract<ViewMessage, { kind: ToView.DashboardResult }>).result;
const lastNote = (posted: ViewMessage[]) => posted.filter((m) => m.kind === ToView.ActionDone).at(-1) as Extract<ViewMessage, { kind: ToView.ActionDone }>;

describe('a page run', () => {
  it('says it is a page and not auto-updated', async () => {
    const { send, posted } = rig(await project(files));

    await send({ kind: ToHost.DashboardRun, id: 'q4' });

    expect(lastResult(posted)).toMatchObject({ page: true, autoUpdate: false });
    expect(lastResult(posted).share).toBeUndefined();
  });
});

describe('sharing a page', () => {
  it('publishes the snapshot under the title of the file, remembers the link and shows it', async () => {
    const root = await project(files);
    const { api, calls } = fakeApi();
    const { send, posted } = rig(root, api);

    await send({ kind: ToHost.PageShare, id: 'q4', html: HTML });

    expect(calls.published).toEqual([{ title: 'Q4 report', html: HTML }]);
    expect(lastResult(posted).share).toEqual({ url: 'https://oh.feega.app/v/secret' });
    expect(JSON.parse(await readFile(join(root, '.feega/cache/page-shares.json'), 'utf8'))).toMatchObject({ q4: { id: 'share-1', url: 'https://oh.feega.app/v/secret' } });
  });

  it('keeps the link when the page is opened again', async () => {
    const { api } = fakeApi();
    const { send, posted } = rig(await project(files), api);
    await send({ kind: ToHost.PageShare, id: 'q4', html: HTML });

    await send({ kind: ToHost.DashboardRun, id: 'q4' });

    expect(lastResult(posted).share).toEqual({ url: 'https://oh.feega.app/v/secret' });
  });

  it('refuses a view that is not a page', async () => {
    const { api, calls } = fakeApi();
    const { send, posted } = rig(await project(files), api);

    await send({ kind: ToHost.PageShare, id: 'plain', html: HTML });

    expect(calls.published).toEqual([]);
    expect(lastNote(posted)).toMatchObject({ ok: false, message: 'Only a page can be shared' });
  });

  it('refuses a snapshot that is not a page of html or is too large', async () => {
    const { api, calls } = fakeApi();
    const { send, posted } = rig(await project(files), api);

    await send({ kind: ToHost.PageShare, id: 'q4', html: 'x'.repeat(2_000_000) });

    expect(calls.published).toEqual([]);
    expect(lastNote(posted)).toMatchObject({ ok: false, message: expect.stringMatching(/too large/) });
  });

  it('asks to sign in when there is no account', async () => {
    const { send, posted } = rig(await project(files));

    await send({ kind: ToHost.PageShare, id: 'q4', html: HTML });

    expect(lastNote(posted)).toMatchObject({ ok: false, message: 'Sign in to Feega to share a page' });
  });

  it('only the owner shares: a teammate over the relay is refused', async () => {
    const { api, calls } = fakeApi();
    const { send, posted } = rig(await project(files), api);

    await send({ kind: ToHost.PageShare, id: 'q4', html: HTML, by: { userId: 'u2', name: 'Bo' } });

    expect(calls.published).toEqual([]);
    expect(lastNote(posted)).toMatchObject({ ok: false, message: 'Only the owner can share a page' });
  });

  it('revokes the link and forgets it', async () => {
    const root = await project(files);
    const { api, calls } = fakeApi();
    const { send, posted } = rig(root, api);
    await send({ kind: ToHost.PageShare, id: 'q4', html: HTML });

    await send({ kind: ToHost.PageUnshare, id: 'q4' });

    expect(calls.revoked).toEqual(['share-1']);
    expect(lastResult(posted).share).toBeUndefined();
    expect(JSON.parse(await readFile(join(root, '.feega/cache/page-shares.json'), 'utf8'))).toEqual({});
  });

  it('keeps the link when the revoke fails, and says so', async () => {
    const { api } = fakeApi();
    const { send, posted } = rig(await project(files), { ...api, revoke: async () => Promise.reject(new Error('offline')) });
    await send({ kind: ToHost.PageShare, id: 'q4', html: HTML });

    await send({ kind: ToHost.PageUnshare, id: 'q4' });

    expect(lastNote(posted)).toMatchObject({ ok: false, message: 'Could not stop sharing: offline' });
    expect(lastResult(posted).share).toEqual({ url: 'https://oh.feega.app/v/secret' });
  });
});

describe('auto-update of a page', () => {
  it('is turned on and off by the owner, in the file of the page', async () => {
    const root = await project(files);
    const { send, posted } = rig(root);

    await send({ kind: ToHost.PageAuto, id: 'q4', on: true });

    expect(JSON.parse(await readFile(join(root, `${VIEWS}/q4.json`), 'utf8'))).toMatchObject({ kind: 'page', autoUpdate: true });
    expect(lastResult(posted)).toMatchObject({ autoUpdate: true });

    await send({ kind: ToHost.PageAuto, id: 'q4', on: false });

    expect(lastResult(posted)).toMatchObject({ autoUpdate: false });
  });

  it('is refused for a teammate over the relay', async () => {
    const root = await project(files);
    const { send, posted } = rig(root);

    await send({ kind: ToHost.PageAuto, id: 'q4', on: true, by: { userId: 'u2', name: 'Bo' } });

    expect(JSON.parse(await readFile(join(root, `${VIEWS}/q4.json`), 'utf8'))).not.toHaveProperty('autoUpdate');
    expect(lastNote(posted)).toMatchObject({ ok: false, message: 'Only the owner can change auto-update' });
  });
});
