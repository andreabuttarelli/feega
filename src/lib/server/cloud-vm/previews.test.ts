import { describe, expect, it } from 'vitest';
import { PREVIEW_MAX_BYTES, previewStoreOf, rebased } from './previews';
import { PREVIEW_BASE_PLACEHOLDER } from '$lib/cloud/preview-placeholder';
import { memoryBucket, uploaded as published } from './memory-bucket';

const DAY_MS = 86_400_000;
const HTML = new TextEncoder().encode('<p>hi</p>');
describe('the preview store', () => {
  it('serves the uploaded files once finished, never outside the preview, and nothing once revoked by its owner', async () => {
    const { store, id } = await published({ 'index.html': HTML });

    expect(await store.file(id, 'index.html')).toBeNull();
    const { expiresAt } = await store.finish(id, 'u1', 0);

    expect(expiresAt).toBe(7 * DAY_MS);
    expect(new TextDecoder().decode((await store.file(id, 'index.html')) ?? undefined)).toBe('<p>hi</p>');
    expect(await store.file(id, '../meta.json')).toBeNull();
    expect(await store.file(id, 'missing.js')).toBeNull();
    expect(await store.revoke(id, 'u2')).toBe(false);
    expect(await store.revoke(id, 'u1')).toBe(true);
    expect(await store.file(id, 'index.html')).toBeNull();
  });

  it('accepts only 1, 7 or 30 days and never hands out an upload for source maps or env files', async () => {
    await expect(published({ 'index.html': HTML }, { days: 365 })).rejects.toThrow();

    const { uploads } = await published({ 'index.html': HTML, 'a.js.map': HTML, '.env': HTML, 'x/.env.local': HTML });
    expect(uploads.map(({ path }) => path)).toEqual(['index.html']);
  });

  it('refuses a build without index.html or over the size cap before any upload', async () => {
    await expect(published({ 'a.js': HTML })).rejects.toThrow(/index.html/);

    const { bucket } = memoryBucket();
    await expect(previewStoreOf(bucket).begin({ owner: 'u1', repo: 'a/b', days: 1, sizes: { 'index.html': PREVIEW_MAX_BYTES + 1 } })).rejects.toThrow(/MB/);
  });

  it('finishes only for its owner and only when every file landed within the cap', async () => {
    const { store, id } = await published({ 'index.html': HTML });
    await expect(store.finish(id, 'u2')).rejects.toThrow();

    const { bucket } = memoryBucket();
    const missing = previewStoreOf(bucket);
    const begun = await missing.begin({ owner: 'u1', repo: 'a/b', days: 1, sizes: { 'index.html': 1 } });
    await expect(missing.finish(begun.id, 'u1')).rejects.toThrow(/index.html/);
  });

  it('drops the whole preview when the uploaded bytes outgrow the declared cap', async () => {
    const { store, id, uploads, upload } = await published({ 'index.html': HTML });
    upload(uploads[0].url, new Uint8Array(PREVIEW_MAX_BYTES + 1));

    await expect(store.finish(id, 'u1')).rejects.toThrow(/MB/);
    expect(await store.meta(id)).toBeNull();
  });
});

describe('rebased', () => {
  it('points root URLs in HTML and CSS at the preview, and leaves protocol-relative ones', () => {
    expect(rebased('<script src="/a.js"></script><a href="//cdn/x">', 'text/html', '/p/1/')).toBe('<script src="/p/1/a.js"></script><a href="//cdn/x">');
    expect(rebased('b{background:url(/i.png)}', 'text/css', '/p/1/')).toBe('b{background:url(/p/1/i.png)}');
    expect(rebased('fetch("/api")', 'text/javascript', '/p/1/')).toBe('fetch("/api")');
  });

  it('swaps the build placeholder for the preview path in HTML, CSS, JS and JSON, without prefixing it twice', () => {
    const at = PREVIEW_BASE_PLACEHOLDER;

    expect(rebased(`<script src="${at}/_app/a.js"></script><link href="/b.css">`, 'text/html', '/p/1/')).toBe('<script src="/p/1/_app/a.js"></script><link href="/p/1/b.css">');
    expect(rebased(`b{background:url(${at}/i.png)}`, 'text/css', '/p/1/')).toBe('b{background:url(/p/1/i.png)}');
    expect(rebased(`import("${at}/_app/x.js");const base="${at}"`, 'text/javascript', '/p/1/')).toBe('import("/p/1/_app/x.js");const base="/p/1"');
    expect(rebased(`{"base":"${at}"}`, 'application/json', '/p/1/')).toBe('{"base":"/p/1"}');
  });
});
