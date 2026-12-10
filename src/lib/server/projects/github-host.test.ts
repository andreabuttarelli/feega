import { describe, expect, it } from 'vitest';
import { AccessError, RepoRefusal, RepoRefused } from '$lib/server/cloud-vm/github';
import { SaveRefusal } from './save';
import { hostOf } from './github-host';

const hub = (over: object) => ({ createRepo: async () => ({ repo: 'ada/x', branch: 'main' }), startHistory: async () => {}, ...over }) as never;

describe('hostOf', () => {
  it('turns a taken name into a refusal', async () => {
    const host = hostOf(hub({ createRepo: async () => { throw new RepoRefused(RepoRefusal.NameTaken); } }));

    expect(await host.createRepo('x')).toEqual({ ok: false, refusal: SaveRefusal.NameTaken });
  });

  it('turns a missing app permission into a refusal', async () => {
    const host = hostOf(hub({ createRepo: async () => { throw new RepoRefused(RepoRefusal.NoPermission); } }));

    expect(await host.createRepo('x')).toEqual({ ok: false, refusal: SaveRefusal.NoPermission });
  });

  it('turns a repo the app cannot write to into a refusal', async () => {
    const host = hostOf(hub({ startHistory: async () => { throw new AccessError('u'); } }));

    expect(await host.startHistory({ repo: 'ada/x', branch: 'main', files: {}, message: 'm' })).toEqual({ ok: false, refusal: SaveRefusal.NoAccess });
  });

  it('lets any other failure through', async () => {
    const host = hostOf(hub({ createRepo: async () => { throw new Error('boom'); } }));

    await expect(host.createRepo('x')).rejects.toThrow('boom');
  });
});
