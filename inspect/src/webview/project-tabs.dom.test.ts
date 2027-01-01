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
import { newTab, type Tab } from './tab-bar';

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

const project = (key: string, current: boolean, tabs: { id: string; title: string }[], icon: string | null, branch: string | null): MenuProject => ({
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
  tabs: tabs.map((tab) => ({ ...tab, closable: true, kind: SideTab.Page })),
  activeTab: tabs[0]?.id ?? ''
});

const state = (projects: ReturnType<typeof project>[]): DeskState => ({ projects, cloud: [], chats: [], railOpen: false, signedIn: false, fullScreen: false, platform: 'darwin', updateReady: false });

const show = (desk: DeskState | null, tabs: Tab[]) => {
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
    onadd: vi.fn()
  };
  mounted = mount(WorkTabs, { target: document.body, props });
  flushSync();

  return props;
};

const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

it('draws groups with favicons and clicks and closes across projects', () => {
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

  click(groups[1].querySelector<HTMLElement>('[data-testid=group-fav]')!);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.ShowTab, 'blog', undefined, 'blog-home');

  const remote = [...groups[1].querySelectorAll<HTMLElement>('[data-testid=tab]')];
  click(remote[1]);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.ShowTab, 'blog', undefined, 'blog-about');

  mockDesk.bridge.act.mockClear();
  click(remote[0].querySelector<HTMLElement>('[data-testid=tab-close]')!);
  expect(mockDesk.bridge.act).toHaveBeenCalledWith(DeskAct.CloseTab, 'blog', undefined, 'blog-home');
  expect(mockDesk.bridge.act).toHaveBeenCalledTimes(1);

  const fav = groups[1].querySelector<HTMLElement>('[data-testid=group-fav]')!;
  fav.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  flushSync();
  expect(document.querySelector('[data-testid=group-context]')).not.toBeNull();
  click(document.querySelector<HTMLElement>('[data-testid=group-close-project]')!);
  expect(mockDesk.bridge.act).toHaveBeenLastCalledWith(DeskAct.CloseProject, 'blog');
});

it('looks as before with one project open', () => {
  const local = { ...newTab(SideTab.Page, '/', 'Home'), id: 'shop-home' };
  show(state([project('shop', true, [{ id: 'shop-home', title: 'Home' }], 'data:image/svg+xml,shop', 'main')]), [local]);

  expect(document.querySelector('[data-testid=project-group]')).toBeNull();
  expect(document.querySelector('[data-testid=group-fav]')).toBeNull();
  expect(document.querySelector('[data-testid=tab]')?.getAttribute('title')).toBe('Home');
});
