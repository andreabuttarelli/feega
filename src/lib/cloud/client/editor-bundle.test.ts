import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildOf, editorBundle, forgetEditorBundle } from './editor-bundle';
import { clearedForBuild, type StaleStorage } from './stale-storage';

function browser(stored: string | null) {
  const wiped: string[] = [];
  const state = { stored };
  const storage: StaleStorage = {
    readBuild: () => state.stored,
    writeBuild: (id) => void (state.stored = id),
    targets: [{ name: 'dependency cache', wipe: async () => void wiped.push('deps') }]
  };

  return { storage, wiped };
}

describe('a browser holding an older editor bundle', () => {
  it('is wiped even when the VM assets did not change', async () => {
    const { storage, wiped } = browser(buildOf('assets-1', 'old'));
    await clearedForBuild(storage, buildOf('assets-1', 'new'));
    expect(wiped).toEqual(['deps']);
  });

  it('is kept when bundle and assets are both unchanged', async () => {
    const { storage, wiped } = browser(buildOf('assets-1', 'same'));
    await clearedForBuild(storage, buildOf('assets-1', 'same'));
    expect(wiped).toEqual([]);
  });
});

describe('an editor bundle behind a service worker that cached the old one', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    forgetEditorBundle();
  });

  function network() {
    const asked: string[] = [];
    const answer = (url: string) => {
      asked.push(url);
      if (url.startsWith('/cloud-vm/feega.version')) {
        return new Response('newhash');
      }
      if (url === '/cloud-vm/feega.json') {
        return new Response(JSON.stringify({ 'cli.cjs': 'stale' }));
      }

      return new Response(JSON.stringify({ 'cli.cjs': 'fresh' }));
    };
    vi.stubGlobal('fetch', async (url: string) => answer(url));

    return asked;
  }

  it('is fetched from a URL named after the build, which no cache can hold stale', async () => {
    const asked = network();

    const { bundle, hash } = await editorBundle();

    expect(bundle).toEqual({ 'cli.cjs': 'fresh' });
    expect(hash).toBe('newhash');
    expect(asked).toContain('/cloud-vm/feega.json?v=newhash');
  });

  it('asks for the build version with a URL that is new every time', async () => {
    const asked = network();

    await editorBundle();

    expect(asked[0]).toMatch(/^\/cloud-vm\/feega\.version\?\d+$/);
  });
});
