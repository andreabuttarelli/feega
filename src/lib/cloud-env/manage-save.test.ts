import { describe, expect, it } from 'vitest';
import { writeKeys, type Call } from './manage-save';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const PATH = '/api/v1/projects/p1/env';

function recorder(status: (path: string) => number = () => HTTP_OK) {
  const calls: { path: string; method: string; body?: unknown }[] = [];
  const call: Call = async (path, init) => {
    calls.push({ path, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });

    return { status: status(path) };
  };

  return { call, calls };
}

describe('writing the changes of a site\'s keys', () => {
  it('sends nothing when nothing changed', async () => {
    const { call, calls } = recorder();

    expect(await writeKeys(call, PATH, { puts: [], removes: [] })).toBe(true);
    expect(calls).toEqual([]);
  });

  it('replaces and adds keys with one write', async () => {
    const { call, calls } = recorder();

    await writeKeys(call, PATH, { puts: [{ key: 'PUBLIC_SITE_URL', value: 'https://a.test' }], removes: [] });

    expect(calls).toEqual([{ path: PATH, method: 'PUT', body: { vars: [{ key: 'PUBLIC_SITE_URL', value: 'https://a.test' }] } }]);
  });

  it('removes a key by its name', async () => {
    const { call, calls } = recorder();

    await writeKeys(call, PATH, { puts: [], removes: ['STRIPE_SECRET_KEY'] });

    expect(calls).toEqual([{ path: `${PATH}?key=STRIPE_SECRET_KEY`, method: 'DELETE', body: undefined }]);
  });

  it('says it failed when the server refuses one of them, as it does a viewer', async () => {
    const { call } = recorder((path) => (path.includes('?key=') ? HTTP_FORBIDDEN : HTTP_OK));

    expect(await writeKeys(call, PATH, { puts: [{ key: 'A_KEY', value: 'x' }], removes: ['B_KEY'] })).toBe(false);
  });
});
