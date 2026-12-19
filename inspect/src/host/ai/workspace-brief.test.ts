import { describe, expect, it } from 'vitest';
import { Layout, type Workspace } from '../workspace-model';
import { briefOf, projectRootOf, rootsOf, workspaceBrief, type BriefInput } from './workspace-brief';

const siblings: BriefInput = {
  layout: Layout.Siblings,
  hosts: { 'app.example': 'app' },
  projects: [
    { name: 'Landing', path: 'landing', framework: 'astro', root: '/w/landing', url: 'http://127.0.0.1:4321/', current: true },
    { name: 'App', path: 'app', framework: 'sveltekit', root: '/w/app', url: null, current: false }
  ]
};

describe('the workspace brief', () => {
  it('names every project with its root, framework and dev server, and marks the current one', () => {
    const text = workspaceBrief(siblings);

    expect(text).toContain('- Landing (landing, astro) /w/landing · http://127.0.0.1:4321/ · current');
    expect(text).toContain('- App (app, sveltekit) /w/app · not running');
  });

  it('lists the hosts map', () => {
    expect(workspaceBrief(siblings)).toContain('app.example → app');
  });

  it('tells sibling repos apart: one repo per project, another one needs its own worktree', () => {
    const text = workspaceBrief(siblings);

    expect(text).toContain('siblings');
    expect(text).toContain('feega_worktree');
  });

  it('says a monorepo is one checkout', () => {
    const text = workspaceBrief({ ...siblings, layout: Layout.Monorepo });

    expect(text).toContain('monorepo');
    expect(text).not.toContain('feega_worktree');
  });

  it('leaves out the hosts line when there are none', () => {
    expect(workspaceBrief({ ...siblings, hosts: {} })).not.toContain('hosts');
  });
});

const found = (layout: Layout): Workspace => ({
  layout,
  hosts: {},
  projects: [
    { name: 'Docs', path: 'apps/docs', framework: 'astro', icon: null },
    { name: 'Web', path: 'apps/web', framework: 'next', icon: null }
  ]
});

describe('the roots of a workspace', () => {
  it('are the roots of every project, or the one root when there is no workspace', () => {
    expect(rootsOf(found(Layout.Monorepo), '/w', '/w/apps/docs')).toEqual(['/w/apps/docs', '/w/apps/web']);
    expect(rootsOf(null, '/w', '/w/solo')).toEqual(['/w/solo']);
  });
});

describe('the brief of a run', () => {
  const urls = async (path: string) => (path === 'apps/docs' ? 'http://127.0.0.1:1/' : null);

  it('is nothing without a workspace', async () => {
    expect(await briefOf(null, { folder: '/w', app: null, dir: '/w', urlOf: urls })).toBeNull();
  });

  it('points a monorepo run at the projects inside its own worktree', async () => {
    const text = await briefOf(found(Layout.Monorepo), { folder: '/w', app: 'apps/docs', dir: '/home/wt/id/apps/docs', urlOf: urls });

    expect(text).toContain('/home/wt/id/apps/web · not running');
    expect(text).toContain('/home/wt/id/apps/docs · http://127.0.0.1:1/ · current');
  });

  it('points a siblings run at the real roots of the other repos', async () => {
    const text = await briefOf(found(Layout.Siblings), { folder: '/w', app: 'apps/docs', dir: '/w/.feega-worktrees/id', urlOf: urls });

    expect(text).toContain('/w/apps/web · not running');
    expect(text).toContain('/w/.feega-worktrees/id · http://127.0.0.1:1/ · current');
  });
});

describe('naming a project', () => {
  it.each(['apps/web', 'Web', 'web', '/w/apps/web'])('finds the root of %s', (wanted) => {
    expect(projectRootOf(found(Layout.Siblings), '/w', wanted)).toBe('/w/apps/web');
  });

  it('finds nothing for a stranger', () => {
    expect(projectRootOf(found(Layout.Siblings), '/w', 'nope')).toBeNull();
    expect(projectRootOf(null, '/w', 'web')).toBeNull();
  });
});
