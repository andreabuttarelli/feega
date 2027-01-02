import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mockDesk = vi.hoisted(() => ({ bridge: undefined as { shell?: string } | undefined, desk: { state: null } }));

vi.mock('./desk-state.svelte', () => mockDesk);
vi.mock('./host', () => ({ toHost: vi.fn() }));

import SideRail from './SideRail.svelte';
import { toHost } from './host';
import { ToHost } from '../messages';
import { openChats } from './open-chats.svelte';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskChat, type MenuProject } from './project-menu';

const logo = createRawSnippet(() => ({ render: () => '<span></span>' }));

const project = (key: string, current: boolean): MenuProject => ({ key, kind: ProjectKind.Open, name: key, status: ProjectStatus.Ready, working: false, waiting: 0, current, at: 0, icon: null });

const chat = (at: string, id: string, title: string, updatedAt: number, over: Partial<DeskChat> = {}): DeskChat => ({
  project: at,
  projectName: at,
  icon: null,
  chat: id,
  title,
  agent: 'claude',
  slug: null,
  face: null,
  updatedAt,
  state: ChatState.Idle,
  ...over
});

let mounted: ReturnType<typeof mount> | null = null;
const holds: (() => void)[] = [];

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  holds.splice(0).forEach((stop) => stop());
  document.body.innerHTML = '';
  vi.mocked(toHost).mockClear();
});

type Over = {
  open?: boolean;
  chats?: DeskChat[];
  currentChat?: string | null;
  currentProject?: string;
  projects?: MenuProject[];
  onact?: ReturnType<typeof vi.fn>;
};

const show = (over: Over = {}) => {
  mounted && unmount(mounted);
  document.body.innerHTML = '';
  const onact = over.onact ?? vi.fn();
  mounted = mount(SideRail, {
    target: document.body,
    props: {
      open: over.open ?? true,
      projects: over.projects ?? [project('shop', true), project('blog', false)],
      chats: over.chats ?? [chat('shop', 'mine', 'Hero', 10), chat('shop', 'side', 'Side', 5)],
      currentChat: over.currentChat === undefined ? 'mine' : over.currentChat,
      currentProject: over.currentProject ?? 'shop',
      account: 'ada@x.test',
      team: null,
      usage: 25,
      onact,
      waiting: false,
      onsignin: vi.fn(),
      oncancel: vi.fn(),
      onsignout: vi.fn(),
      oninvite: null,
      onconnect: null,
      pairing: null,
      onpair: vi.fn(),
      logo
    }
  });
  flushSync();

  return onact;
};

const click = (element: Element) => {
  (element as HTMLElement).click();
  flushSync();
};

const press = (element: Element, key: string) => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  flushSync();
};

const fire = (element: Element, type: string) => {
  element.dispatchEvent(new Event(type, { bubbles: type.startsWith('focus') }));
  flushSync();
};

const row = (id: string) => document.querySelector<HTMLButtonElement>(`[data-testid=rail-chat][data-chat=${id}]`);
const sceneRow = () => document.querySelector<HTMLButtonElement>('[data-testid=rail-scene]');
const toggle = () => document.querySelector<HTMLButtonElement>('[data-testid=rail-scene-toggle]')!;
const faces = () => sceneRow()!.querySelector('[data-testid=rail-scene-faces]')!;
const markCount = () => faces().querySelectorAll('.mark').length;

const hold = (entries: Record<string, string> = { side: 'side', float: 'float' }) => {
  const front = vi.fn();
  let held = $state.raw(Object.keys(entries));
  const drop = (gone: string) => (held = held.filter((chat) => chat !== gone));
  holds.push(openChats.hold(() => held.map((chat) => ({ chat, front, drop: () => drop(chat) }))));
  flushSync();

  return front;
};

describe('scene rows in the sidebar', () => {
  it('shows the chats on the scene as one row with shared faces and waiting over running', () => {
    hold();
    show({
      chats: [
        chat('shop', 'mine', 'Hero', 10, { state: ChatState.Working }),
        chat('shop', 'side', 'Side', 5, { state: ChatState.Waiting }),
        chat('shop', 'float', 'Float', 2)
      ]
    });

    expect(document.querySelectorAll('[data-testid=rail-chat]')).toHaveLength(0);
    const scene = sceneRow()!;
    expect(scene).not.toBeNull();
    expect(scene.textContent).toContain('Hero, Side, Float');
    expect(scene.getAttribute('title')).toBe('Hero, Side, Float');
    expect(scene.getAttribute('aria-disabled')).toBeNull();
    expect(scene.querySelector('[data-testid=rail-scene-faces]')?.getAttribute('data-count')).toBe('3');
    expect(markCount()).toBe(3);
    const dot = scene.querySelector<HTMLElement>('[data-testid=chat-dot]')!;
    expect(dot.dataset.state).toBe(ChatState.Waiting);
    expect(dot.classList.contains('waiting')).toBe(true);
  });

  it('draws two faces side by side and three plus a count for four chats', () => {
    hold({ side: 'side' });
    show({ chats: [chat('shop', 'mine', 'Hero', 10), chat('shop', 'side', 'Side', 5)] });
    expect(faces().getAttribute('data-layout')).toBe('2');
    expect(markCount()).toBe(2);

    mounted && unmount(mounted);
    holds.splice(0).forEach((stop) => stop());
    hold({ side: 'side', float: 'float', four: 'four' });
    show({
      chats: [
        chat('shop', 'mine', 'Hero', 10),
        chat('shop', 'side', 'Side', 5),
        chat('shop', 'float', 'Float', 4),
        chat('shop', 'four', 'Four', 3)
      ]
    });
    expect(faces().getAttribute('data-layout')).toBe('4');
    expect(markCount()).toBe(3);
    expect(faces().querySelector('[data-testid=rail-scene-more]')?.textContent).toBe('+1');
  });

  it('keeps the scene faces still until hover or focus', async () => {
    hold();
    show({ chats: [chat('shop', 'mine', 'Hero', 10), chat('shop', 'side', 'Side', 5)] });
    const scene = sceneRow()!;
    expect(scene.querySelectorAll('[data-testid=living-face]')).toHaveLength(0);
    fire(scene.closest('.scene-row')!, 'pointerenter');
    await vi.waitFor(() => expect(scene.querySelectorAll('[data-testid=living-face]').length).toBeGreaterThan(0));
    fire(scene.closest('.scene-row')!, 'pointerleave');
    expect(scene.querySelectorAll('[data-testid=living-face]')).toHaveLength(0);
  });

  it('focuses the leading chat when the project is in view', () => {
    const front = hold({ side: 'side', two: 'two' });
    const onact = show({
      chats: [chat('shop', 'side', 'Side', 5), chat('shop', 'two', 'Two', 2)],
      currentChat: null
    });

    click(sceneRow()!);
    expect(front).toHaveBeenCalledOnce();
    expect(onact).not.toHaveBeenCalledWith(DeskAct.Switch, 'shop', 'side');
  });

  it('switches project like a normal row when the project is not in view', () => {
    const onact = show({
      chats: [chat('blog', 'one', 'One', 5), chat('blog', 'two', 'Two', 2)]
    });
    holds.push(openChats.hold(() => [{ chat: 'one', front: vi.fn() }, { chat: 'two', front: vi.fn() }]));
    flushSync();

    click(sceneRow()!);
    expect(onact).toHaveBeenCalledWith(DeskAct.Switch, 'blog', 'one');
  });

  it('opens the chevron with keyboard arrows and lists the chats below', () => {
    hold();
    show({ chats: [chat('shop', 'mine', 'Hero', 10), chat('shop', 'side', 'Side', 5)] });
    const scene = sceneRow()!;
    const wrapper = scene.closest('.scene-row')!;

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('[data-testid=rail-scene-chats]')).toBeNull();
    press(wrapper, 'ArrowRight');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    const members = [...document.querySelectorAll<HTMLElement>('[data-testid=rail-scene-chat]')];
    expect(members.map((member) => member.dataset.chat)).toEqual(['mine', 'side']);
    expect(document.querySelector('[data-testid=rail-scene-chats]')?.classList.contains('scene-members')).toBe(true);

    press(wrapper, 'ArrowLeft');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('[data-testid=rail-scene-chats]')).toBeNull();
    click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
  });

  it('focuses, renames and takes a chat off the scene from the list', () => {
    const front = hold();
    show({ chats: [chat('shop', 'mine', 'Hero', 10), chat('shop', 'side', 'Side', 5)] });
    click(toggle());

    const side = document.querySelector<HTMLElement>('[data-testid=rail-scene-chat][data-chat=side]')!;
    click(side.querySelector('.scene-member-main')!);
    expect(front).toHaveBeenCalledOnce();
    expect(document.querySelector('[data-testid=rail-scene-chat][data-chat=mine] [data-testid=rail-scene-remove]')).toBeNull();

    click(side.querySelector('[data-testid=rail-scene-rename]')!);
    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-chat-rename-input]')!;
    input.value = 'Renamed';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    expect(toHost).toHaveBeenCalledWith({ kind: ToHost.AiRename, chat: 'side', title: 'Renamed' });

    click(document.querySelector('[data-testid=rail-scene-chat][data-chat=side] [data-testid=rail-scene-remove]')!);
    expect(sceneRow()).toBeNull();
    expect(row('mine')).not.toBeNull();
    expect(row('side')).not.toBeNull();
  });

  it('splits the scene row into single rows while searching', () => {
    hold();
    show({ chats: [chat('shop', 'mine', 'Hero', 10), chat('shop', 'side', 'Side', 5)] });
    (document.querySelector<HTMLButtonElement>('button[aria-label="Search chats"]')!).click();
    flushSync();
    const input = document.querySelector<HTMLInputElement>('[data-testid=rail-search]')!;
    input.value = 'e';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    expect(sceneRow()).toBeNull();
    expect([...document.querySelectorAll<HTMLElement>('[data-testid=rail-chat]')].map((one) => one.dataset.chat)).toEqual(['mine', 'side']);
    expect(row('side')?.getAttribute('aria-disabled')).toBeNull();
  });

  it('draws the same cell in the closed sidebar tile', () => {
    hold();
    show({
      open: false,
      chats: [
        chat('shop', 'mine', 'Hero', 10),
        chat('shop', 'side', 'Side', 5),
        chat('shop', 'float', 'Float', 2)
      ]
    });

    expect(document.querySelectorAll('[data-testid=rail-chat]')).toHaveLength(0);
    const tile = sceneRow()!;
    expect(tile.classList.contains('face-tile')).toBe(true);
    expect(tile.querySelector('[data-testid=rail-scene-faces]')?.getAttribute('data-count')).toBe('3');
    expect(markCount()).toBe(3);
    expect(tile.getAttribute('title')).toBe('Hero, Side, Float');
  });
});
