import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskChat, type MenuProject } from './project-menu';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

const project = (key: string, current: boolean): MenuProject => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current, at: 0, icon: null });

const RECENT = Date.now() - 100_000;
const chat = (at: string, id: string, updatedAt: number): DeskChat => ({ project: at, projectName: at, icon: null, chat: id, title: id, agent: 'claude', slug: null, face: null, updatedAt: RECENT + updatedAt * 1000, state: ChatState.Idle });

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const show = (onact: (act: DeskAct, key?: string, chat?: string) => void) => {
  const props = $state({
    open: true,
    projects: [project('shop', true), project('blog', false)],
    chats: [chat('shop', 'mine', 2), chat('blog', 'other', 1)],
    currentChat: 'mine',
    currentProject: 'shop',
    account: 'ada@x.test',
    team: null,
    usage: null,
    onact,
    onnewchat: vi.fn(),
    waiting: false,
    onsignin: vi.fn(),
    oncancel: vi.fn(),
    onsignout: vi.fn(),
    oninvite: null,
    onconnect: null,
    pairing: null,
    onpair: vi.fn(),
    logo
  });
  mounted = mount(SideRail, { target: document.body, props });
  flushSync();

  return props;
};

const row = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=rail-chat][data-chat=${id}]`)!;
const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

describe('picking chats in the sidebar', () => {
  it('sends the switch with the chat id and clears the mark when the shown chat or project changes', () => {
    const onact = vi.fn();
    const props = show(onact);
    click(row('other'));

    expect(onact).toHaveBeenCalledWith(DeskAct.Switch, 'blog', 'other');
    expect(row('other').getAttribute('aria-current')).toBe('true');

    props.currentChat = 'changed';
    flushSync();
    expect(row('other').getAttribute('aria-current')).toBe('false');

    props.currentChat = 'mine';
    flushSync();
    click(row('other'));
    props.projects = [project('shop', false), project('blog', true)];
    flushSync();
    expect(row('other').getAttribute('aria-current')).toBe('false');

    props.projects = [project('shop', true), project('blog', false)];
    flushSync();
    expect(row('mine').getAttribute('aria-current')).toBe('true');
  });

  it('drops a picked row that no longer exists and clears its mark', () => {
    const props = show(vi.fn());
    click(row('other'));
    expect(row('other').getAttribute('aria-current')).toBe('true');

    props.chats = [chat('shop', 'mine', 2)];
    flushSync();
    expect(document.querySelector('[data-testid=rail-chat][data-chat=other]')).toBeNull();

    props.chats = [chat('shop', 'mine', 2), chat('blog', 'other', 1)];
    flushSync();
    expect(row('other').getAttribute('aria-current')).toBe('false');
  });
});
