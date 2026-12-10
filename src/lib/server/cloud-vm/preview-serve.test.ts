import { describe, expect, it } from 'vitest';
import { previewStoreOf } from './previews';
import { uploaded } from './memory-bucket';
import { servePreview } from './preview-serve';
import { previewTokenOf } from './signed';

const SECRET = 's';

async function published() {
  const { store, id } = await uploaded({ 'index.html': '<script src="/a.js"></script>', 'a.js': 'x()' }, { days: 1 });
  const { expiresAt } = await store.finish(id, 'u1');

  return { store, id, token: previewTokenOf(id, expiresAt, SECRET) };
}

const ask = (store: ReturnType<typeof previewStoreOf>, id: string, path: string, search = '', now?: number) =>
  servePreview({ store, secret: SECRET, id, pathname: `/p/${id}${path ? `/${path}` : ''}`, search: new URLSearchParams(search), now });

describe('servePreview', () => {
  it('trades the link token for a root that carries it in the path', async () => {
    const { store, id, token } = await published();
    const response = await ask(store, id, '', `t=${token}`);

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(`/p/${id}/${token}/`);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('serves the page rebased onto the token path in a sandbox, and SPA routes fall back to index.html', async () => {
    const { store, id, token } = await published();
    const page = await ask(store, id, `${token}/pricing`);

    expect(await page.text()).toBe(`<script src="/p/${id}/${token}/a.js"></script>`);
    expect(page.headers.get('content-security-policy')).toContain('sandbox');
    expect(await (await ask(store, id, `${token}/a.js`)).text()).toBe('x()');
    expect((await ask(store, id, `${token}/missing.js`)).status).toBe(404);
  });

  it('refuses a document or an asset without the token, with a wrong one, and after expiry', async () => {
    const { store, id, token } = await published();
    const later = Date.now() + 2 * 86_400_000;

    expect((await ask(store, id, '')).status).toBe(403);
    expect((await ask(store, id, 'a.js')).status).toBe(403);
    expect((await ask(store, id, `${token}x/a.js`)).status).toBe(403);
    expect((await ask(store, id, `${token}/a.js`, '', later)).status).toBe(403);
    expect((await ask(store, id, `${token}/pricing`, '', later)).status).toBe(403);
  });

  it('refuses a bad link token, and says gone for an unknown preview', async () => {
    const { store, id, token } = await published();

    expect((await ask(store, id, '', `t=${token}x`)).status).toBe(403);
    expect((await ask(store, 'nope', '', `t=${token}`)).status).toBe(404);
  });
});
