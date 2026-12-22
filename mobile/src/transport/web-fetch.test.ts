import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fetchAccount } from '../account';
import { listProjects } from '../projects';
import { attachHost, listHosts, webFetch, type Api } from './relay';

const original = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = function strict(this: unknown, url: string) {
    if (this !== undefined && this !== globalThis) {
      throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
    }

    const bodies: Record<string, unknown> = {
      '/api/v1/hosts': { machines: [] },
      '/api/v1/projects': { projects: [] },
      '/api/v1/me/bootstrap': { data: { shell: { profile: { name: 'A', email: 'a@b.c' }, org: { name: 'O', role: 'owner' } } } },
      '/api/v1/hosts/h1/attach': { url: 'https://x/__feega/auth?token=t' }
    };
    const key = Object.keys(bodies).find((path) => url.endsWith(path))!;

    return Promise.resolve({ ok: true, status: 200, headers: new Headers(), json: async () => bodies[key] });
  } as never;
});

afterEach(() => {
  globalThis.fetch = original;
});

const api = (): Api => ({ base: 'https://oh.feega.app', token: 'jwt', send: webFetch });

describe('the app fetch, handed to each client the way app-state does', () => {
  it('lists hosts', async () => {
    expect(await listHosts(api())).toEqual([]);
  });

  it('lists projects', async () => {
    expect(await listProjects(api())).toEqual([]);
  });

  it('reads the account', async () => {
    expect((await fetchAccount(api())).reach).toBe('ok');
  });

  it('attaches a host', async () => {
    expect((await attachHost(api(), 'h1')).url).toContain('/__feega/auth');
  });
});
