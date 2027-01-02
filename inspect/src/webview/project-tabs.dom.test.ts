// @vitest-environment jsdom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';

const host = vi.hoisted(() => ({ hear: (_: unknown) => undefined as unknown, toHost: vi.fn() }));
vi.mock('./host', async (original) => ({ ...(await original<typeof import('./host')>()), toHost: host.toHost, fromHost: (handle: (message: unknown) => unknown) => void (host.hear = handle) }));

const mockDesk = vi.hoisted(() => ({ bridge: { act: vi.fn() }, desk: { state: null as unknown } }));
vi.mock('./desk-state.svelte', () => mockDesk);

import WorkTabs from './WorkTabs.svelte';
import { SideTab } from './chat-layout';
import { DeskAct, ProjectKind, ProjectStatus, type DeskState, type MenuProject } from './project-menu';
import { PublishMark } from './publish-button';
import { newTab, type Entry, type Tab } from './tab-bar';

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const share = createRawSnippet(() => ({ render: () => '<span></span>' }));
let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  mockDesk.bridge.act.mockClear();
});

const project = (key: string, current: boolean, tabs: { id: string; title: string }[], icon: string | null, branch: string | null, over: Partial<MenuProject> = {}): MenuProject => ({
  key,
  kind: ProjectKind.Open,
  name: key,
  status: ProjectStatus.Ready,
  working: false,
  waiting: 0,
  current,
  at: 0,
  icon,
  branch,
  folder: '/repo',
  mainBranch: 'main',
  tabs: tabs.map((tab) => ({ ...tab, closable: true, kind: SideTab.Page })),
  activeTab: tabs[0]?.id ?? '',
  ...over
});

const state = (projects: MenuProject[], filter?: DeskState['filter']): DeskState => ({ projects, cloud: [], chats: [], railOpen: false, railWidth: 288, signedIn: false, fullScreen: false, platform: 'darwin', updateReady: false, filter });

const show = (desk: DeskState | null, tabs: Tab[], extra: Record<string, unknown> = {}) => {
  mockDesk.desk.state = desk;
  const props = {
    pieces: [],
    share,
    tabs,
    active: tabs[0]?.id ?? '',
    wide: false,
    entries: () => null,
    lists: () => null,
    onselect: vi.fn(),
    onclose: vi.fn(),
    onpin: vi.fn(),
    onduplicate: vi.fn(),
    onothers: vi.fn(),
    onreopen: vi.fn(),
    recent: [],
    onrestore: vi.fn(),
    onmove: vi.fn(),
    onopen: vi.fn(),
    onlist: vi.fn(),
    cansplit: () => false,
    onsplit: vi.fn(),
    ondetach: vi.fn(),
    onscatter: vi.fn(),
    onwide: vi.fn(),
    ...extra
  };
  mounted = mount(WorkTabs, { target: document.body, props: props as never });
  flushSync();

  return props;
};

const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

const rightClick = (element: Element) => {
  element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  flushSync();
};

it('draws groups with favicons and opens and closes tabs across projects', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main'), project('blog', false, [{ id: 'blog-home', title: 'Home' }, { id: 'blog-about', title: 'About' }], 'data:image/svg+xml,blog', 'dev')]), [local]);

  const groups = [...document.querySelectorAll<HTMLElement>('[data-testid=project-group]')];
  expect(groups).toHaveLength(2);
  expect(groups[0].classList.contains('current')).toBe(true);
  expect(groups[0].querySelector<HTMLImageElement>('[data-testid=group-fav] img')?.src).toContain('shop');
  expect(groups[1].querySelector<HTMLImageElement>('[data-testid=group-fav] img')?.src).toContain('blog');
  expect(groups[1].querySelector<HTMLElement>('[data-testid=group-fav]')?.getAttribute('title')).toBe('blog / dev');
  expect(groups[0].querySelector<HTMLElement>('[data-testid=tab]')?.getAttribute('title')).toBe('Home, shop');
  expect(groups[1].querySelector<HTMLElement>('[data-testid=tab]')?.getAttribute('title')).toBe('Home, blog');

  const remote = [...groups[1].querySelectorAll<HTMLElement>('[data-testid=tab]')];
  click(remote[1]);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.ShowTab, 'blog', undefined, 'blog-about');

  mockDesk.bridge.act.mockClear();
  click(remote[0].querySelector<HTMLElement>('[data-testid=tab-close]')!);
  expect(mockDesk.bridge.act).toHaveBeenCalledWith(DeskAct.CloseTab, 'blog', undefined, 'blog-home');
  expect(mockDesk.bridge.act).toHaveBeenCalledTimes(1);

  const fav = groups[1].querySelector<HTMLElement>('[data-testid=group-fav]')!;
  click(fav);
  expect(document.querySelector('[data-testid=group-context]')).not.toBeNull();
  expect(document.querySelector<HTMLElement>('[data-testid=group-branch]')?.textContent).toContain('dev');
  click(document.querySelector<HTMLElement>('[data-testid=group-close-project]')!);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.CloseProject, 'blog');
});

it('gives every group its own plus at the end', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main'), project('blog', false, [{ id: 'blog-home', title: 'Home' }], 'data:image/svg+xml,blog', 'dev')]), [local]);

  const groups = [...document.querySelectorAll<HTMLElement>('[data-testid=project-group]')];
  expect(groups.map((group) => group.querySelectorAll('[data-testid=tab-plus]').length)).toEqual([1, 1]);
  expect(groups[0].lastElementChild?.getAttribute('data-testid')).toBe('tab-plus');
});

it('keeps the favicon and a single plus with one project open', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main')]), [local]);

  expect(document.querySelector('[data-testid=project-group]')).toBeNull();
  expect(document.querySelector('[data-testid=group-fav]')).not.toBeNull();
  expect(document.querySelectorAll('[data-testid=tab-plus]')).toHaveLength(1);
  expect(document.querySelector('[data-testid=tab]')?.getAttribute('title')).toBe('Home');
  click(document.querySelector<HTMLElement>('[data-testid=group-fav]')!);
  expect(document.querySelector('[data-testid=group-context]')).not.toBeNull();
});

it('opens the favicon menu with branch, publish dot, publish row and close project', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  const props = show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'feat/hero', { mainBranch: 'main' })]), [local], { publishMark: PublishMark.Running, canPublish: true, onpublish: vi.fn() });

  expect(document.querySelector<HTMLElement>('[data-testid=publish-dot]')?.dataset.mark).toBe(PublishMark.Running);
  click(document.querySelector<HTMLElement>('[data-testid=group-fav]')!);
  expect(document.querySelector('[data-testid=group-context]')).not.toBeNull();
  expect(document.querySelector('[data-testid=worktree-switcher]')).not.toBeNull();
  expect(document.querySelector('[data-testid=publish-row]')?.textContent).toContain('publish shop');
  expect(document.querySelector('[data-testid=group-close-project]')).not.toBeNull();
  click(document.querySelector<HTMLElement>('[data-testid=publish-row]')!);
  expect((props as unknown as { onpublish: ReturnType<typeof vi.fn> }).onpublish).toHaveBeenCalled();
  expect(document.querySelector('[data-testid=group-context]')).toBeNull();
});

it('shows the branch name only off main, shortened with the full name in the tip', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main', { mainBranch: 'main' })]), [local]);
  expect(document.querySelector('[data-testid=group-branch]')).toBeNull();

  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  const branch = 'feature/a-very-long-branch-name';
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', branch, { mainBranch: 'main' })]), [local]);
  const tag = document.querySelector<HTMLElement>('[data-testid=group-branch]');

  expect(tag?.textContent).toContain('…');
  expect(tag?.textContent).not.toBe(branch);
  expect(tag?.getAttribute('title')).toBe(branch);
});

it('says the branch is shared with another app in the same folder, not a worktree group', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'landing-home' };
  show(state([
    project('landing', true, [{ id: 'landing-home', title: 'Home' }], 'data:image/svg+xml,landing', 'dev', { name: 'landing', folder: '/repo' }),
    project('shop', false, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'dev', { name: 'shop', folder: '/repo' }),
    project('wt', false, [{ id: 'wt-home', title: 'Home' }], 'data:image/svg+xml,wt', 'hero', { name: 'wt', folder: '/repo-wt' })
  ]), [local]);

  click(document.querySelector<HTMLElement>('[data-testid=group-fav]')!);
  expect(document.querySelector('[data-testid=shared-branch]')?.textContent).toContain('Shared with shop');

  const wt = [...document.querySelectorAll<HTMLElement>('[data-testid=group-fav]')].find((one) => one.dataset.project === 'wt')!;
  click(wt);
  expect(document.querySelector<HTMLElement>('[data-testid=group-context] [data-testid=group-branch]')?.textContent).toContain('hero');
  expect(document.querySelector('[data-testid=shared-branch]')).toBeNull();
});

it('starts the plus menu with apps when the repo has several, picks one and shows its pages', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'landing-home' };
  const onpickapp = vi.fn();
  const onopen = vi.fn();
  const home: Entry = { key: '/', label: 'Home', title: 'Home' };
  const entries = (kind: SideTab): Entry[] | null => (kind === SideTab.Page ? [home] : null);
  show(state([project('repo', true, [{ id: 'landing-home', title: 'Home' }], 'data:image/svg+xml,repo', 'main')]), [local], {
    entries,
    onopen,
    onpickapp,
    currentApp: 'landing',
    apps: [{ name: 'landing', path: 'landing', icon: 'data:image/svg+xml,landing' }, { name: 'app.example', path: 'app.example', icon: null }]
  });

  click(document.querySelector<HTMLElement>('[data-testid=tab-plus]')!);
  const apps = [...document.querySelectorAll<HTMLElement>('[data-testid=tab-app]')];
  expect(apps.map((one) => one.dataset.app)).toEqual(['landing', 'app.example']);
  expect(apps[0].querySelector<HTMLImageElement>('img')?.src).toContain('landing');
  expect(apps[0].querySelector('[data-testid=tab-app-current]')).not.toBeNull();
  expect(apps[1].querySelector('[data-testid=tab-app-current]')).toBeNull();

  click(apps[1]);
  expect(onpickapp).toHaveBeenCalledWith('app.example');
  expect(document.querySelector('[data-testid=tab-menu]')).not.toBeNull();
  expect(document.querySelector<HTMLInputElement>('[data-testid=tab-search]')?.placeholder).toBe('Search page');
  click(document.querySelector<HTMLElement>('[data-testid=tab-entry]')!);
  expect(onopen).toHaveBeenCalledWith(SideTab.Page, expect.objectContaining({ key: '/' }));
});

it('shows no apps in the plus menu without several apps', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main')]), [local], { apps: [], currentApp: 'shop' });

  click(document.querySelector<HTMLElement>('[data-testid=tab-plus]')!);
  expect(document.querySelectorAll('[data-testid=tab-app]')).toHaveLength(0);
  expect(document.querySelector('[data-testid=tab-menu]')).not.toBeNull();
});

it('offers no add item in the plus menu', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main')]), [local]);

  click(document.querySelector<HTMLElement>('[data-testid=tab-plus]')!);
  expect([...document.querySelectorAll('[data-testid=tab-menu] button')].map((one) => one.textContent!.trim())).not.toContain('add');
});

it('keeps the current group with favicon and plus when its last tab is closed, beside the others', () => {
  show(state([project('shop', true, [], 'data:image/svg+xml,shop', 'main'), project('blog', false, [{ id: 'blog-home', title: 'Home' }], 'data:image/svg+xml,blog', 'dev')]), []);

  const groups = [...document.querySelectorAll<HTMLElement>('[data-testid=project-group]')];
  expect(groups).toHaveLength(2);
  expect(groups[0].querySelector('[data-testid=group-fav]')).not.toBeNull();
  expect(groups[0].querySelector('[data-testid=tab-plus]')).not.toBeNull();
  expect(groups[1].querySelector('[data-testid=tab]')?.getAttribute('title')).toBe('Home, blog');
});

it('opens the menu of a project without git in place', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main'), project('blog', false, [{ id: 'blog-home', title: 'Home' }], 'data:image/svg+xml,blog', null, { hasGit: false })]), [local]);

  const fav = [...document.querySelectorAll<HTMLElement>('[data-testid=group-fav]')].find((one) => one.dataset.project === 'blog')!;
  click(fav);

  expect(document.querySelector('[data-testid=group-context]')).not.toBeNull();
  expect(mockDesk.bridge.act).not.toHaveBeenCalled();
});

it('brings a project forward with its menu or publish panel from a non-current favicon menu', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(
    state([
      project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main', { publishMark: PublishMark.Running, publishDisabled: true, canPublish: true }),
      project('blog', false, [{ id: 'blog-home', title: 'Home' }], 'data:image/svg+xml,blog', 'dev', { publishMark: PublishMark.Failed, publishDisabled: false, canPublish: true })
    ]),
    [local],
    { publishMark: PublishMark.Running, canPublish: true, publishDisabled: true }
  );

  const groups = [...document.querySelectorAll<HTMLElement>('[data-testid=project-group]')];
  expect(groups[0].querySelector<HTMLElement>('[data-testid=publish-dot]')?.dataset.mark).toBe(PublishMark.Running);
  expect(groups[1].querySelector<HTMLElement>('[data-testid=publish-dot]')?.dataset.mark).toBe(PublishMark.Failed);

  click(groups[1].querySelector<HTMLElement>('[data-testid=group-fav]')!);
  expect(document.querySelector('[data-testid=group-context]')).not.toBeNull();
  expect(document.querySelector<HTMLButtonElement>('[data-testid=publish-row]')?.disabled).toBe(false);
  click(document.querySelector<HTMLElement>('[data-testid=group-context] [data-testid=group-branch]')!);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.ProjectMenu, 'blog');

  mockDesk.bridge.act.mockClear();
  click(groups[1].querySelector<HTMLElement>('[data-testid=group-fav]')!);
  click(document.querySelector<HTMLElement>('[data-testid=publish-row]')!);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.ProjectMenu, 'blog', undefined, 'publish');
});

it('narrows the tab groups to the selection and keeps the current project in sight', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  const all = state(
    [
      project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main'),
      project('blog', false, [{ id: 'blog-home', title: 'Home' }], 'data:image/svg+xml,blog', 'main'),
      project('docs', false, [{ id: 'docs-home', title: 'Home' }], 'data:image/svg+xml,docs', 'main')
    ],
    { keys: ['blog'], folders: ['/work/blog'], name: null }
  );
  show(all, [local]);

  const keys = [...document.querySelectorAll<HTMLElement>('[data-testid=project-group]')].map((group) => group.dataset.project);
  expect(keys).toEqual(['shop', 'blog']);
  expect(document.querySelector('[data-project=docs]')).toBeNull();

  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  const narrowed = state(
    [
      project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main'),
      project('blog', false, [{ id: 'blog-home', title: 'Home' }], 'data:image/svg+xml,blog', 'main'),
      project('docs', false, [{ id: 'docs-home', title: 'Home' }], 'data:image/svg+xml,docs', 'main')
    ],
    { keys: ['shop', 'blog'], folders: ['/work/shop', '/work/blog'], name: null }
  );
  show(narrowed, [local]);

  expect([...document.querySelectorAll<HTMLElement>('[data-testid=project-group]')].map((group) => group.dataset.project)).toEqual(['shop', 'blog']);
  expect(document.querySelector('[data-project=docs]')).toBeNull();
});

it('keeps Cmd+[ and Cmd+] for back and forward and Cmd+Shift+] for the next tab', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  const onback = vi.fn();
  const onforward = vi.fn();
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main'), project('blog', false, [{ id: 'blog-home', title: 'Home' }], 'data:image/svg+xml,blog', 'dev')]), [local], { onback, onforward });

  const press = (key: string, code: string, shiftKey = false) => {
    const event = new KeyboardEvent('keydown', { key, code, metaKey: true, shiftKey, bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    flushSync();

    return event;
  };

  press('[', 'BracketLeft');
  press(']', 'BracketRight');
  expect(onback).toHaveBeenCalledTimes(1);
  expect(onforward).toHaveBeenCalledTimes(1);

  mockDesk.bridge.act.mockClear();
  press(']', 'BracketRight', true);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.ShowTab, 'blog', undefined, 'blog-home');
  expect(onforward).toHaveBeenCalledTimes(1);
});
