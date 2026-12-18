import { describe, expect, it } from 'vitest';
import { factsOf } from './dev-server';
import { detectWorkspace } from './workspace';
import { Layout } from './workspace-model';
import { MONOREPO_FILES, SIBLING_FILES, fixture } from './workspace-fixtures';

const detect = async (files: Record<string, string>) => {
  const folder = fixture(files);

  return detectWorkspace(folder, await factsOf(folder));
};

describe('a folder with several apps', () => {
  it('is a monorepo workspace when one repo holds the apps', async () => {
    const found = await detect(MONOREPO_FILES);

    expect(found?.layout).toBe(Layout.Monorepo);
    expect(found?.projects.map((p) => p.path)).toEqual(['apps/docs', 'apps/web']);
  });

  it('is a siblings workspace when each app is its own repo', async () => {
    const found = await detect(SIBLING_FILES);

    expect(found?.layout).toBe(Layout.Siblings);
    expect(found?.projects.map((p) => p.path)).toEqual(['app.example', 'landing']);
  });

  it('names each project after its manifest and labels the framework', async () => {
    const found = await detect(SIBLING_FILES);

    expect(found?.projects).toEqual([expect.objectContaining({ name: 'web', framework: 'Next.js' }), expect.objectContaining({ name: 'docs', framework: 'Astro' })]);
  });
});

describe('a folder with one app', () => {
  it('is not a workspace', async () => {
    expect(await detect({ 'package.json': JSON.stringify({ name: 'solo', scripts: { dev: 'x' }, dependencies: { next: '15' } }) })).toBeNull();
  });
});

describe('a workspace file', () => {
  it('is not a workspace when it excludes all but one app', async () => {
    const found = await detect({ ...MONOREPO_FILES, '.feega/workspace.json': JSON.stringify({ projects: [{ name: 'Marketing', path: 'apps/docs' }] }) });

    expect(found).toBeNull();
  });

  it('keeps the order and names it gives', async () => {
    const found = await detect({ ...MONOREPO_FILES, '.feega/workspace.json': JSON.stringify({ projects: [{ name: 'Site', path: 'apps/web' }, { name: 'Docs', path: 'apps/docs' }] }) });

    expect(found?.projects.map((p) => [p.name, p.path])).toEqual([['Site', 'apps/web'], ['Docs', 'apps/docs']]);
  });

  it('drops a path that is not a runnable app', async () => {
    const found = await detect({ ...MONOREPO_FILES, '.feega/workspace.json': JSON.stringify({ projects: [{ name: 'Web', path: 'apps/web' }, { name: 'Gone', path: 'apps/gone' }, { name: 'Out', path: '../out' }, { name: 'Docs', path: 'apps/docs' }] }) });

    expect(found?.projects.map((p) => p.path)).toEqual(['apps/web', 'apps/docs']);
  });

  it('is ignored when it is not valid JSON', async () => {
    const found = await detect({ ...MONOREPO_FILES, '.feega/workspace.json': '{nope' });

    expect(found?.projects).toHaveLength(2);
  });
});

describe('hosts in a workspace file', () => {
  const withHosts = (hosts: unknown) => ({ ...MONOREPO_FILES, '.feega/workspace.json': JSON.stringify({ hosts }) });

  it('map a production host to the project that serves it', async () => {
    const found = await detect(withHosts({ 'app.example': 'apps/web', 'www.example': 'apps/docs/' }));

    expect(found?.hosts).toEqual({ 'app.example': 'apps/web', 'www.example': 'apps/docs' });
  });

  it('are empty when the file gives none', async () => {
    expect((await detect(MONOREPO_FILES))?.hosts).toEqual({});
  });

  it('drop a host whose project is not in the workspace', async () => {
    const found = await detect(withHosts({ 'app.example': 'apps/web', 'gone.example': 'apps/gone', bad: 7 }));

    expect(found?.hosts).toEqual({ 'app.example': 'apps/web' });
  });

  it('keep working when the file also lists projects', async () => {
    const found = await detect({ ...MONOREPO_FILES, '.feega/workspace.json': JSON.stringify({ projects: [{ name: 'Web', path: 'apps/web' }, { name: 'Docs', path: 'apps/docs' }], hosts: { 'app.example': 'apps/web' } }) });

    expect(found?.projects.map((p) => p.name)).toEqual(['Web', 'Docs']);
    expect(found?.hosts).toEqual({ 'app.example': 'apps/web' });
  });
});
