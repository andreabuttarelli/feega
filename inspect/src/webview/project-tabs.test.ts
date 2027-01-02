import { describe, expect, it } from 'vitest';
import { ProjectKind, ProjectStatus, type MenuProject } from './project-menu';
import { branchShown, flatTabs, openGroups, sharedGroups, shortBranch, shortcutTarget, tabShortcutOf, TabMove, visibleGroups } from './project-tabs';

const project = (key: string, current: boolean, tabs: string[], active = tabs[0] ?? '', over: Partial<MenuProject> = {}): MenuProject => ({
  key,
  kind: ProjectKind.Open,
  name: key,
  status: ProjectStatus.Ready,
  working: false,
  waiting: 0,
  current,
  at: 0,
  icon: null,
  tabs: tabs.map((title) => ({ id: `${key}-${title}`, title, closable: true })),
  activeTab: active ? `${key}-${active}` : '',
  ...over
});

describe('groups of project tabs', () => {
  it('keeps the order projects were opened in and leaves out recent ones', () => {
    const recent: MenuProject = { ...project('old', false, ['Home']), kind: ProjectKind.Recent };
    const groups = openGroups([project('shop', true, ['Home', 'About']), recent, project('blog', false, ['Home'])]);
    const shown = visibleGroups(groups);

    expect(shown.map((group) => group.key)).toEqual(['shop', 'blog']);
    expect(shown[0].tabs.map((tab) => tab.title)).toEqual(['Home', 'About']);
    expect(shown[1].tabs.map((tab) => tab.title)).toEqual(['Home']);
    expect(shown[0].current).toBe(true);
    expect(shown[1].current).toBe(false);
  });

  it('leaves out a project whose last tab was closed', () => {
    const groups = openGroups([project('shop', true, ['Home']), project('blog', false, [])]);

    expect(visibleGroups(groups).map((group) => group.key)).toEqual(['shop']);
  });

  it('keeps the current project with no tabs and the other open projects', () => {
    const groups = openGroups([project('shop', true, []), project('blog', false, ['Home'])]);

    expect(visibleGroups(groups).map((group) => group.key)).toEqual(['shop', 'blog']);
  });

  it('flattens tabs across groups in the order shown', () => {
    const groups = visibleGroups(openGroups([project('shop', true, ['Home', 'About']), project('blog', false, ['Home'])]));

    expect(flatTabs(groups)).toEqual([
      { project: 'shop', tab: 'shop-Home' },
      { project: 'shop', tab: 'shop-About' },
      { project: 'blog', tab: 'blog-Home' }
    ]);
  });
});

describe('tab shortcuts across groups', () => {
  const groups = visibleGroups(openGroups([project('shop', true, ['Home', 'About'], 'About'), project('blog', false, ['Home']), project('docs', false, ['Intro']) ]));
  const press = (key: string, over = {}) => ({ key, code: key.length === 1 && key >= '1' && key <= '9' ? `Digit${key}` : undefined, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over });

  it('picks number keys over all tabs and wraps next and previous', () => {
    expect(shortcutTarget(groups, 'shop', 'shop-About', tabShortcutOf(press('3', { metaKey: true }))!)).toEqual({ project: 'blog', tab: 'blog-Home' });
    expect(shortcutTarget(groups, 'shop', 'shop-About', tabShortcutOf(press('Tab', { ctrlKey: true }))!)).toEqual({ project: 'blog', tab: 'blog-Home' });
    expect(shortcutTarget(groups, 'shop', 'shop-Home', tabShortcutOf(press('Tab', { ctrlKey: true, shiftKey: true }))!)).toEqual({ project: 'docs', tab: 'docs-Intro' });
    expect(tabShortcutOf(press('w', { ctrlKey: true }))).toEqual({ move: TabMove.Close });
    expect(shortcutTarget(groups, 'shop', 'shop-About', tabShortcutOf(press('w', { metaKey: true }))!)).toEqual({ project: 'shop', tab: 'shop-About' });
  });

  it('works with Cmd or Ctrl and ignores plain letters', () => {
    expect(tabShortcutOf(press('1', { ctrlKey: true }))).toEqual({ move: TabMove.Pick, index: 1 });
    expect(tabShortcutOf(press('1'))).toBeNull();
    expect(tabShortcutOf(press(']', { metaKey: true, shiftKey: true, code: 'BracketRight' }))).toEqual({ move: TabMove.Next });
    expect(tabShortcutOf(press('[', { metaKey: true, shiftKey: true, code: 'BracketLeft' }))).toEqual({ move: TabMove.Previous });
  });
});

describe('branches and shared folders', () => {
  it('shows a branch name only off the main branch and shortens it in the middle', () => {
    const main = openGroups([project('shop', true, ['Home'], 'Home', { branch: 'main', mainBranch: 'main' })])[0];
    const feature = 'feature/a-very-long-branch-name';
    const off = openGroups([project('shop', true, ['Home'], 'Home', { branch: feature, mainBranch: 'main' })])[0];
    const none = openGroups([project('shop', true, ['Home'], 'Home', { branch: null })])[0];

    expect(branchShown(main)).toBeNull();
    expect(branchShown(off)).toBe(feature);
    expect(branchShown(none)).toBeNull();
    expect(shortBranch(feature)).toContain('…');
    expect(shortBranch(feature).length).toBeLessThanOrEqual(16);
  });

  it('shares the branch only between apps of the same repo and folder, not a worktree beside', () => {
    const groups = openGroups([
      project('landing', true, ['Home'], 'Home', { folder: '/repo', branch: 'dev', mainBranch: 'main' }),
      project('shop', false, ['Home'], 'Home', { folder: '/repo', branch: 'dev', mainBranch: 'main' }),
      project('wt', false, ['Home'], 'Home', { folder: '/repo-wt', branch: 'wt', mainBranch: 'main' })
    ]);

    expect(sharedGroups(groups, groups[0]).map((one) => one.key)).toEqual(['shop']);
    expect(sharedGroups(groups, groups[1]).map((one) => one.key)).toEqual(['landing']);
    expect(sharedGroups(groups, groups[2])).toEqual([]);
    expect(groups[2].branch).toBe('wt');
  });
});
