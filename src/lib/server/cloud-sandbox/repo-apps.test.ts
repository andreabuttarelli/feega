import { describe, expect, it } from 'vitest';
import { appsOfRepo } from './repo-apps';

const kit = (name: string) => JSON.stringify({ name, scripts: { dev: 'vite dev' }, devDependencies: { '@sveltejs/kit': '2' } });
const next = (name: string) => JSON.stringify({ name, scripts: { dev: 'next dev' }, dependencies: { next: '15' } });

function repo(files: Record<string, string>) {
  return {
    treeAt: async () => Object.keys(files).map((path) => ({ path, sha: path, size: files[path].length })),
    blobText: async (_repo: string, sha: string) => files[sha]
  };
}

describe('the apps a repository holds', () => {
  it('lists each app with its name, folder and framework, the root as a dot', async () => {
    const apps = await appsOfRepo(repo({ 'package.json': kit('feega'), 'landing/package.json': next('landing') }), 'acme/shop', 'abc');

    expect(apps).toEqual([
      { app: '.', name: 'feega', framework: 'SvelteKit' },
      { app: 'landing', name: 'landing', framework: 'Next.js' }
    ]);
  });

  it('leaves out fixtures, tests, templates and examples', async () => {
    const files = { 'web/package.json': kit('web'), 'examples/basic/package.json': kit('basic'), 'templates/blog/package.json': kit('blog'), 'packages/x/tests/app/package.json': kit('t'), 'test/fixtures/a/package.json': kit('f'), 'apps/e2e/package.json': kit('e') };

    expect((await appsOfRepo(repo(files), 'acme/shop', 'abc')).map((one) => one.app)).toEqual(['web']);
  });

  it('names a folder from its last segment when the manifest has no name', async () => {
    const files = { 'apps/site/package.json': JSON.stringify({ scripts: { dev: 'vite dev' }, devDependencies: { '@sveltejs/kit': '2' } }) };

    expect((await appsOfRepo(repo(files), 'acme/shop', 'abc'))[0].name).toBe('site');
  });
});
