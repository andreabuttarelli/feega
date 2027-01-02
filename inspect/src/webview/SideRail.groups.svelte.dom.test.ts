import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskChat, type MenuProject } from './project-menu';
import { ChatRailOp, applyChatRail, railChangeOf, type ChatRail } from './chat-groups';
import { chatPanels } from './chat-panels-state.svelte';
import { EMPTY_PANELS, openBeside } from './chat-panels';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));
const project = (key: string, current: boolean): MenuProject => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current, at: 0, icon: null });
const NOW = Date.now();
const chat = (projectKey: string, id: string, title: string, at: number, over: Partial<DeskChat> = {}): DeskChat => ({ project: projectKey, projectName: projectKey, icon: null, chat: id, title, agent: 'claude', slug: null, face: null, updatedAt: NOW - at * 1000, state: ChatState.Idle, ...over });

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  chatPanels.restore(EMPTY_PANELS, () => {});
  document.body.innerHTML = '';
});

type Over = { open?: boolean; chats?: DeskChat[]; rail?: ChatRail; currentChat?: string | null; currentProject?: string; onnewchat?: () => void };

const show = (over: Over = {}) => {
  const changes: string[] = [];
  const props = $state({
    open: over.open ?? true,
    projects: [project('shop', true), project('blog', false)],
    chats: over.chats ?? [chat('shop', 'mine', 'Hero', 1), chat('shop', 'side', 'Side', 2), chat('blog', 'other', 'Pricing', 3)],
    rail: over.rail ?? { groups: [], pins: [] },
    currentChat: over.currentChat === undefined ? 'mine' : over.currentChat,
    currentProject: over.currentProject ?? 'shop',
    account: 'ada@x.test',
    team: null,
    onact: (act: DeskAct, key?: string) => {
      if (act !== DeskAct.ChatRail || !key) {
        return;
      }
      changes.push(key);
      const change = railChangeOf(key);
      const next = change && applyChatRail(props.rail, change, () => 'new-group');
      if (next) {
        props.rail = next;
      }
    },
    onnewchat: over.onnewchat ?? vi.fn(),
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

  return { props, changes };
};

const row = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=rail-chat][data-chat=${id}]`)!;
const rowWrap = (id: string) => document.querySelector<HTMLElement>(`[data-testid=rail-chat-row][data-row-id=${id}]`)!;
const groupWrap = (id: string) => document.querySelector<HTMLElement>(`[data-testid=rail-group-row][data-row-id=${id}]`)!;
const groupButton = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=rail-group][data-group=${id}]`)!;
const pointer = (element: Element, type: string, x: number, y: number) => {
  element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  flushSync();
};
const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

describe('saved groups in the sidebar', () => {
  it('draws stacked faces, project tabs and opens the whole group of the project in view', () => {
    const { props } = show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2), chat('blog', 'c', 'Gamma', 3), chat('blog', 'other', 'Other', 4)],
      rail: { groups: [{ id: 'g1', name: 'Sidebar and releases', chats: ['a', 'b', 'c'] }], pins: [] },
      currentChat: 'other'
    });

    expect(document.querySelector('[data-testid=rail-group-faces]')?.getAttribute('data-count')).toBe('3');
    expect([...document.querySelectorAll<HTMLElement>('[data-testid=rail-group-project]')].map((one) => one.dataset.project)).toEqual(['shop', 'blog']);

    click(groupButton('g1'));
    expect(props.rail.groups).toEqual([{ id: 'g1', name: 'Sidebar and releases', chats: ['a', 'b', 'c'] }]);
    expect(chatPanels.layout.panels.map((panel) => panel.chat)).toEqual(['b']);
  });

  it('clicking a single chat closes the others on screen and leaves the saved group whole', () => {
    const { props, changes } = show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2), chat('shop', 'side', 'Side', 3)],
      rail: { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: [] },
      currentChat: 'side'
    });
    click(groupButton('g1'));
    expect(chatPanels.layout.panels).toHaveLength(1);

    click(row('side'));
    expect(chatPanels.layout.panels).toEqual([]);
    expect(props.rail.groups).toEqual([{ id: 'g1', name: null, chats: ['a', 'b'] }]);
    expect(changes).toEqual([]);
  });

  it('opens every chat of a group from its menu', () => {
    show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2), chat('shop', 'side', 'Side', 3)],
      rail: { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: [] },
      currentChat: 'side'
    });
    click(document.querySelector('[data-testid=rail-group-more]')!);
    click(document.querySelector('[data-testid=rail-group-open]')!);

    expect(chatPanels.layout.panels.map((panel) => panel.chat)).toEqual(['b']);
    expect(document.querySelector('[data-testid=rail-group-menu]')).toBeNull();
  });

  it('opens a group without the chats of others that were beside', () => {
    show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2), chat('shop', 'side', 'Side', 3)],
      rail: { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: [] },
      currentChat: 'a'
    });
    chatPanels.set(openBeside(EMPTY_PANELS, 'side'));

    click(groupButton('g1'));
    expect(chatPanels.layout.panels.map((panel) => panel.chat)).toEqual(['b']);
  });

  it('a new chat is its own row above and never joins or splits a group', () => {
    const onnewchat = vi.fn();
    const { props, changes } = show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2)],
      rail: { groups: [{ id: 'g1', name: null, chats: ['a', 'b'] }], pins: [] },
      onnewchat
    });
    click(document.querySelector('[data-testid=rail-new-chat]')!);
    expect(onnewchat).toHaveBeenCalledOnce();

    props.chats = [...props.chats, chat('shop', 'fresh', 'New chat', 0)];
    flushSync();
    expect(row('fresh')).not.toBeNull();
    expect(props.rail.groups).toEqual([{ id: 'g1', name: null, chats: ['a', 'b'] }]);
    expect(changes).toEqual([]);
  });
});

describe('dragging chats with pointer events', () => {
  it('drops a chat onto a group and saves the change through the rail rules', () => {
    const { props, changes } = show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2), chat('shop', 'c', 'Gamma', 3)],
      rail: { groups: [{ id: 'g1', name: 'Group', chats: ['a', 'b'] }], pins: [] }
    });

    pointer(row('c'), 'pointerdown', 10, 10);
    pointer(groupWrap('g1'), 'pointermove', 60, 60);
    expect(document.querySelector('[data-testid=rail-drag-ghost]')).not.toBeNull();
    expect(groupWrap('g1').classList.contains('drop')).toBe(true);
    pointer(groupWrap('g1'), 'pointerup', 60, 60);

    expect(changes).toHaveLength(1);
    expect(JSON.parse(changes[0]!)).toMatchObject({ op: ChatRailOp.Put, chat: 'c', group: 'g1' });
    expect(props.rail.groups[0]?.chats).toEqual(['a', 'b', 'c']);
    expect(document.querySelector('[data-testid=rail-drag-ghost]')).toBeNull();
  });

  it('drops a chat onto another chat to make a new group', () => {
    const { props, changes } = show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2)],
      rail: { groups: [], pins: [] }
    });

    pointer(row('a'), 'pointerdown', 10, 10);
    pointer(rowWrap('b'), 'pointermove', 80, 80);
    expect(rowWrap('b').classList.contains('drop')).toBe(true);
    pointer(rowWrap('b'), 'pointerup', 80, 80);

    expect(JSON.parse(changes[0]!)).toMatchObject({ op: ChatRailOp.Join, chat: 'a', target: 'b' });
    expect(props.rail.groups).toEqual([{ id: 'new-group', name: null, chats: ['b', 'a'] }]);
    expect(document.querySelectorAll('[data-testid=rail-group-row]')).toHaveLength(1);
  });

  it('pins a chat dropped on the zone over the header', () => {
    const { props } = show({ chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2)] });

    pointer(row('b'), 'pointerdown', 10, 80);
    pointer(rowWrap('b'), 'pointermove', 10, 60);
    const zone = document.querySelector('[data-testid=rail-pinned-zone]')!;
    pointer(zone, 'pointermove', 10, 10);
    pointer(zone, 'pointerup', 10, 10);

    expect(props.rail.pins).toEqual(['b']);
  });

  it('a chat of another project can be pinned but not deleted from its menu', () => {
    const { props } = show({ chats: [chat('shop', 'a', 'Alpha', 1), chat('blog', 'b', 'Beta', 2)] });

    click(rowWrap('b').querySelector('[data-testid=rail-chat-more]')!);
    expect(document.querySelector('[data-testid=rail-chat-delete]')).toBeNull();
    click(document.querySelector('[data-testid=rail-chat-pin]')!);

    expect(props.rail.pins).toEqual(['b']);
  });

  it('unpins a chat dropped in the list below', () => {
    const { props } = show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2)],
      rail: { groups: [], pins: ['a'] }
    });
    const list = document.querySelector('.chat-list')!;

    pointer(row('a'), 'pointerdown', 10, 10);
    pointer(list, 'pointermove', 80, 300);
    pointer(list, 'pointerup', 80, 300);

    expect(props.rail.pins).toEqual([]);
  });

  it('cancels a drag with Escape and changes nothing on the following pointerup', () => {
    const { props, changes } = show({
      chats: [chat('shop', 'a', 'Alpha', 1), chat('shop', 'b', 'Beta', 2)],
      rail: { groups: [], pins: [] }
    });

    pointer(row('a'), 'pointerdown', 10, 10);
    pointer(rowWrap('b'), 'pointermove', 80, 80);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(document.querySelector('[data-testid=rail-drag-ghost]')).toBeNull();
    pointer(rowWrap('b'), 'pointerup', 80, 80);

    expect(changes).toEqual([]);
    expect(props.rail.groups).toEqual([]);
  });
});

describe('recent chats in the sidebar', () => {
  const DAY = 24 * 60 * 60;

  it('hides older chats behind the older button and puts them in the archived view with archived chats', () => {
    const { props } = show({
      chats: [chat('shop', 'fresh', 'Fresh', 60), chat('shop', 'old', 'Old', 8 * DAY), chat('shop', 'gone', 'Gone', 60, { archived: true }), chat('shop', 'pinned', 'Pinned', 9 * DAY)],
      rail: { groups: [], pins: ['pinned'] },
      currentChat: null
    });

    expect(row('fresh')).not.toBeNull();
    expect(row('pinned')).not.toBeNull();
    expect(row('old')).toBeNull();
    expect(document.querySelector('[data-testid=rail-pinned-label]')?.textContent).toBe('Pinned');
    expect(document.querySelector('[data-testid=rail-chats-label]')?.textContent).toBe('Chats');
    const older = document.querySelector<HTMLButtonElement>('[data-testid=rail-older]')!;
    expect(older.textContent).toBe('1 older chat');

    click(older);
    expect(document.querySelector('[data-testid=rail-older-label]')?.textContent).toBe('Older');
    expect(document.querySelector('[data-testid=rail-archived-label]')?.textContent).toBe('Archived');
    expect(row('old')).not.toBeNull();
    expect(row('gone')).not.toBeNull();
    expect(props.rail.pins).toEqual(['pinned']);

    click(document.querySelector('[data-testid=rail-back-to-chats]')!);
    expect(row('old')).toBeNull();
    expect(row('fresh')).not.toBeNull();
  });

  it('searches older chats without switching view', () => {
    show({
      chats: [chat('shop', 'fresh', 'Fresh', 60), chat('shop', 'old', 'Older needle', 9 * DAY)],
      rail: { groups: [], pins: [] },
      currentChat: null
    });
    click(document.querySelector<HTMLButtonElement>('button[aria-label="Search chats"]')!);
    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-search]')!;
    input.value = 'needle';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(row('old')).not.toBeNull();
    expect(document.querySelector('[data-testid=rail-older-label]')).toBeNull();
  });

  it('shows pinned first and drops old unpinned chats in the closed sidebar', () => {
    show({
      open: false,
      chats: [chat('shop', 'fresh', 'Fresh', 60), chat('shop', 'old', 'Old', 9 * DAY), chat('shop', 'pinned', 'Pinned', 9 * DAY)],
      rail: { groups: [], pins: ['pinned'] },
      currentChat: null
    });

    const shown = [...document.querySelectorAll<HTMLElement>('.face-list [data-testid=rail-chat]')].map((one) => one.dataset.chat);
    expect(shown).toEqual(['pinned', 'fresh']);
  });
});
