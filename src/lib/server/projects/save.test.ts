import { describe, expect, it } from 'vitest';
import { SaveRefusal, saveProject, type RepoHost } from './save';

const ASK = { name: 'Shop Front', files: { 'package.json': '{}', 'app/page.tsx': 'x' } };

function fakeHost(over: Partial<RepoHost> = {}) {
  const log: { created: string[]; started: { repo: string; branch: string; files: Record<string, string>; message: string }[] } = { created: [], started: [] };
  const host: RepoHost = {
    createRepo: async (name) => (log.created.push(name), { ok: true, repo: `ada/${name}`, branch: 'main' }),
    startHistory: async (start) => (log.started.push(start), { ok: true }),
    ...over
  };

  return { host, log };
}

describe('saveProject', () => {
  it('creates the repo named after the slug and pushes the current files as its first commit', async () => {
    const { host, log } = fakeHost();

    const out = await saveProject({ host, ask: ASK });

    expect(out).toEqual({ ok: true, repo: 'ada/shop-front', branch: 'main', name: 'Shop Front' });
    expect(log.created).toEqual(['shop-front']);
    expect(log.started).toEqual([{ repo: 'ada/shop-front', branch: 'main', files: ASK.files, message: 'Initial commit' }]);
  });

  it('pushes nothing when the repo is refused', async () => {
    const { host, log } = fakeHost({ createRepo: async () => ({ ok: false, refusal: SaveRefusal.NoPermission }) });

    expect(await saveProject({ host, ask: ASK })).toEqual({ ok: false, refusal: SaveRefusal.NoPermission });
    expect(log.started).toEqual([]);
  });

  it('reports a repo it could not write to', async () => {
    const { host } = fakeHost({ startHistory: async () => ({ ok: false, refusal: SaveRefusal.NoAccess }) });

    expect(await saveProject({ host, ask: ASK })).toEqual({ ok: false, refusal: SaveRefusal.NoAccess });
  });
});
